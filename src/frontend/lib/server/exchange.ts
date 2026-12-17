// 교환 신청·처리 (F-033~F-036). 상태 전이는 행 잠금 + 상태 조건으로 직렬화 (C-7)
import type { Q, Row } from './db'
import { AppError } from '../shared/errors'
import { logChange, type Actor } from './audit'
import { addReserved, applyLedger, lockAccount } from './points'
import { notifyChild, notifyGuardians } from './notify'
import { exSelect, serializeExchange } from './serialize'
import { KID_TEXT, kidNotice } from './kid-text'
import { eulReul } from '../shared/korean'

export async function getExchange(q: Q, familyId: string, id: string, lock = false): Promise<Row> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new AppError('NOT_FOUND')
  if (lock) {
    // LEFT JOIN 은 FOR UPDATE 가 불가하므로 행만 잠그고 다시 조회
    const [l] = await q`select id from exchanges where id = ${id} and family_id = ${familyId} for update`
    if (!l) throw new AppError('NOT_FOUND')
  }
  const [e] = await q`${exSelect(q)} where e.id = ${id} and e.family_id = ${familyId}`
  if (!e) throw new AppError('NOT_FOUND')
  return e
}

async function refresh(q: Q, id: string): Promise<Row> {
  const [e] = await q`${exSelect(q)} where e.id = ${id}`
  return e
}

/** 아이 교환 신청 (API-059) */
export async function requestExchange(q: Q, p: { familyId: string; childId: string; childName: string; rewardId: string; expectedCost: number }) {
  const acc = await lockAccount(q, p.familyId, p.childId)
  if (!/^[0-9a-f-]{36}$/i.test(p.rewardId)) throw new AppError('REWARD_UNAVAILABLE', { kidMessage: KID_TEXT.rewardSoldOut })
  const [r] = await q`select * from rewards where id = ${p.rewardId} and family_id = ${p.familyId} and deleted_at is null`
  if (!r || r.soldOut) throw new AppError('REWARD_UNAVAILABLE', { kidMessage: KID_TEXT.rewardSoldOut })
  if (r.cost !== p.expectedCost) {
    throw new AppError('PRICE_CHANGED', { kidMessage: KID_TEXT.priceChanged, data: { currentCost: r.cost } })
  }
  const available = Math.max(acc.balance - acc.reserved, 0)
  if (available < r.cost) {
    throw new AppError('NOT_ENOUGH_POINTS', { kidMessage: KID_TEXT.needMore(r.cost - available) })
  }
  const [e] = await q`
    insert into exchanges (family_id, child_id, reward_id, reward_name, reward_emoji, reward_image_path, cost)
    values (${p.familyId}, ${p.childId}, ${r.id}, ${r.name}, ${r.emoji}, ${r.imagePath}, ${r.cost}) returning id`
  const account = await addReserved(q, p.childId, r.cost)
  await notifyGuardians(q, {
    familyId: p.familyId, type: 'EXCHANGE_REQUESTED', text: `${p.childName}가 '${r.name}'을(를) 신청했어요.`,
    link: '/parent/rewards', dedupeKey: `EXCHANGE_REQUESTED:${e.id}`,
  })
  await logChange(q, { familyId: p.familyId, type: 'EXCHANGE', targetId: e.id, summary: `${r.name} 교환 신청`, after: { status: 'REQUESTED', cost: r.cost }, actor: { type: 'CHILD', id: p.childId, name: p.childName } })
  return { exchange: await refresh(q, e.id), account }
}

/** 아이 신청 취소 (API-060, P1) */
export async function cancelByChild(q: Q, p: { familyId: string; childId: string; childName: string; id: string }) {
  const e = await getExchange(q, p.familyId, p.id, true)
  if (e.childId !== p.childId) throw new AppError('NOT_FOUND', { kidMessage: KID_TEXT.genericError })
  if (e.status !== 'REQUESTED') throw new AppError('INVALID_STATE', { kidMessage: KID_TEXT.alreadyChecked })
  await lockAccount(q, p.familyId, p.childId)
  await q`update exchanges set status = 'CANCELED_BY_CHILD', updated_at = now() where id = ${e.id}`
  const account = await addReserved(q, p.childId, -e.cost)
  await notifyGuardians(q, { familyId: p.familyId, type: 'EXCHANGE_CANCELED_BY_CHILD', text: `${p.childName}가 '${e.rewardName}' 신청을 취소했어요.`, link: '/parent/rewards', dedupeKey: `EXCHANGE_CANCELED_BY_CHILD:${e.id}` })
  await logChange(q, { familyId: p.familyId, type: 'EXCHANGE', targetId: e.id, summary: `${e.rewardName} 교환 신청 취소`, before: { status: 'REQUESTED' }, after: { status: 'CANCELED_BY_CHILD' }, actor: { type: 'CHILD', id: p.childId, name: p.childName } })
  return { exchange: await refresh(q, e.id), account }
}

type Done = { exchange: Row; account: Row; changed: boolean }

/** 다른 보호자가 먼저 처리한 경우 */
function alreadyProcessed(e: Row): never {
  throw new AppError('ALREADY_PROCESSED', { data: { exchange: serializeExchange(e) } })
}

/** 승인 (바로 주기 포함, API-062) */
export async function approve(q: Q, p: { familyId: string; id: string; actor: Actor; deliverNow: boolean; message?: string }): Promise<Done> {
  const e = await getExchange(q, p.familyId, p.id, true)
  if (e.status === 'CANCELED_BY_CHILD') throw new AppError('INVALID_STATE', { message: '아이가 취소한 신청입니다.' })
  if (e.status !== 'REQUESTED') {
    // 같은 보호자가 같은 결과를 다시 요청하면 현재 상태를 그대로 돌려준다 (C-7)
    const same = e.processedByGuardianId === p.actor.id && (e.status === 'APPROVED' || e.status === 'DELIVERED')
    if (same) return { exchange: e, account: await lockAccount(q, p.familyId, e.childId), changed: false }
    alreadyProcessed(e)
  }
  await lockAccount(q, p.familyId, e.childId)
  const r = await applyLedger(q, {
    familyId: p.familyId, childId: e.childId, type: 'EXCHANGE', requested: e.cost, key: `EXCHANGE:${e.id}`,
    reason: `${e.rewardName} 교환`, ref: { exchangeId: e.id }, actor: p.actor,
  })
  await addReserved(q, e.childId, -e.cost)
  const status = p.deliverNow ? 'DELIVERED' : 'APPROVED'
  await q`
    update exchanges set status = ${status}, approved_at = now(), delivered_at = ${p.deliverNow ? q`now()` : null},
      processed_by_guardian_id = ${p.actor.id ?? null}, processed_at = now(),
      message_to_child = ${p.message || null}, updated_at = now()
    where id = ${e.id}`
  await notifyChild(q, {
    familyId: p.familyId, childId: e.childId, type: p.deliverNow ? 'EXCHANGE_DELIVERED' : 'EXCHANGE_APPROVED',
    text: p.deliverNow ? kidNotice.delivered(e.rewardName) : kidNotice.approved(e.rewardName), link: '/kid/shop',
    dedupeKey: `${p.deliverNow ? 'EXCHANGE_DELIVERED' : 'EXCHANGE_APPROVED'}:${e.id}`,
  })
  await logChange(q, { familyId: p.familyId, type: 'EXCHANGE', targetId: e.id, summary: `${eulReul(e.rewardName)} ${p.deliverNow ? '승인하고 바로 줌' : '승인함'}`, before: { status: 'REQUESTED' }, after: { status }, actor: p.actor })
  return { exchange: await refresh(q, e.id), account: r.account, changed: true }
}

export async function reject(q: Q, p: { familyId: string; id: string; actor: Actor; message?: string }): Promise<Done> {
  const e = await getExchange(q, p.familyId, p.id, true)
  if (e.status === 'CANCELED_BY_CHILD') throw new AppError('INVALID_STATE', { message: '아이가 취소한 신청입니다.' })
  if (e.status === 'REJECTED' && e.processedByGuardianId === p.actor.id) {
    return { exchange: e, account: await lockAccount(q, p.familyId, e.childId), changed: false }
  }
  if (e.status !== 'REQUESTED') alreadyProcessed(e)
  await lockAccount(q, p.familyId, e.childId)
  const account = await addReserved(q, e.childId, -e.cost)
  await q`
    update exchanges set status = 'REJECTED', processed_by_guardian_id = ${p.actor.id ?? null}, processed_at = now(),
      message_to_child = ${p.message || null}, updated_at = now() where id = ${e.id}`
  await notifyChild(q, { familyId: p.familyId, childId: e.childId, type: 'EXCHANGE_REJECTED', text: p.message ? `${kidNotice.rejected(e.rewardName)} "${p.message}"` : kidNotice.rejected(e.rewardName), link: '/kid/shop', dedupeKey: `EXCHANGE_REJECTED:${e.id}` })
  await logChange(q, { familyId: p.familyId, type: 'EXCHANGE', targetId: e.id, summary: `${e.rewardName} 교환 거절`, before: { status: 'REQUESTED' }, after: { status: 'REJECTED' }, actor: p.actor })
  return { exchange: await refresh(q, e.id), account, changed: true }
}

export async function deliver(q: Q, p: { familyId: string; id: string; actor: Actor }): Promise<Done> {
  const e = await getExchange(q, p.familyId, p.id, true)
  if (e.status === 'DELIVERED') return { exchange: e, account: await lockAccount(q, p.familyId, e.childId), changed: false }
  if (e.status !== 'APPROVED') throw new AppError('INVALID_STATE')
  await q`
    update exchanges set status = 'DELIVERED', delivered_at = now(), processed_by_guardian_id = ${p.actor.id ?? null},
      processed_at = now(), updated_at = now() where id = ${e.id}`
  await notifyChild(q, { familyId: p.familyId, childId: e.childId, type: 'EXCHANGE_DELIVERED', text: kidNotice.delivered(e.rewardName), link: '/kid/shop', dedupeKey: `EXCHANGE_DELIVERED:${e.id}` })
  await logChange(q, { familyId: p.familyId, type: 'EXCHANGE', targetId: e.id, summary: `${eulReul(e.rewardName)} 지급 완료`, before: { status: 'APPROVED' }, after: { status: 'DELIVERED' }, actor: p.actor })
  return { exchange: await refresh(q, e.id), account: await lockAccount(q, p.familyId, e.childId), changed: true }
}

/** 보호자 교환 취소 + 포인트 복구 (API-065). 갚을 포인트를 먼저 메운다 */
export async function cancelRefund(q: Q, p: { familyId: string; id: string; actor: Actor; reason?: string }): Promise<Done> {
  const e = await getExchange(q, p.familyId, p.id, true)
  if (e.status !== 'APPROVED' && e.status !== 'DELIVERED') throw new AppError('INVALID_STATE', { message: '취소할 수 없는 상태입니다.' })
  await lockAccount(q, p.familyId, e.childId)
  const r = await applyLedger(q, {
    familyId: p.familyId, childId: e.childId, type: 'EXCHANGE_REFUND', requested: e.cost, key: `EXCHANGE_REFUND:${e.id}`,
    reason: `${e.rewardName} 교환 취소`, ref: { exchangeId: e.id }, actor: p.actor,
  })
  await q`
    update exchanges set status = 'CANCELED_REFUNDED', cancel_reason = ${p.reason || null},
      processed_by_guardian_id = ${p.actor.id ?? null}, processed_at = now(), updated_at = now() where id = ${e.id}`
  await notifyChild(q, { familyId: p.familyId, childId: e.childId, type: 'EXCHANGE_REFUNDED', text: kidNotice.refunded(e.rewardName), link: '/kid/shop', dedupeKey: `EXCHANGE_REFUNDED:${e.id}` })
  await logChange(q, { familyId: p.familyId, type: 'EXCHANGE', targetId: e.id, summary: `${e.rewardName} 교환 취소·포인트 복구`, before: { status: e.status }, after: { status: 'CANCELED_REFUNDED' }, actor: p.actor })
  return { exchange: await refresh(q, e.id), account: r.account, changed: true }
}
