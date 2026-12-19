// 숙제·체크 업무 규칙 (F-013~F-022). 포인트 변경은 points 모듈만 사용
import type { Q, Row } from './db'
import { AppError } from '../shared/errors'
import { eulReul } from '../shared/korean'
import { logChange, type Actor } from './audit'
import { applyLedger, netEarned } from './points'
import { hwSelect } from './serialize'
import { notifyChild } from './notify'
import { kidNotice } from './kid-text'
import { addDays, diffDays, todayKst } from './time'

/** 숙제 1건 조회 (가족 격리: 다른 가족은 404). lock=true면 행 잠금 */
export async function getHomework(q: Q, familyId: string, id: string, lock = false): Promise<Row> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new AppError('NOT_FOUND')
  const [h] = lock
    ? await q`${hwSelect(q)} where h.id = ${id} and h.family_id = ${familyId} and h.deleted_at is null for update of h`
    : await q`${hwSelect(q)} where h.id = ${id} and h.family_id = ${familyId} and h.deleted_at is null`
  if (!h) throw new AppError('NOT_FOUND')
  return h
}

/** 기간 숙제의 시작일을 확인한다. 하루짜리(시작일 없음·같은 날)는 null */
export function checkedStart(startDate: string | null | undefined, dueDate: string): string | null {
  if (!startDate || startDate === dueDate) return null
  if (startDate > dueDate) throw new AppError('VALIDATION_ERROR', { fields: { dueDate: '끝나는 날은 시작하는 날보다 뒤여야 합니다.' } })
  if (dueDate > addDays(startDate, 92)) throw new AppError('VALIDATION_ERROR', { fields: { dueDate: '기간은 최대 3개월입니다.' } })
  return startDate
}

export async function inJudgedPeriod(q: Q, childId: string, date: string): Promise<boolean> {
  const [r] = await q`
    select 1 as x from bonus_periods
    where child_id = ${childId} and result <> 'PENDING' and ${date}::date between period_start and period_end limit 1`
  return !!r
}

async function bumpSeq(q: Q, id: string): Promise<number> {
  const [r] = await q`update homeworks set ledger_seq = ledger_seq + 1 where id = ${id} returning ledger_seq`
  return r.ledgerSeq
}

const actorName = (a: Actor) => a.name ?? '시스템'

/**
 * 체크·해제 (F-020, F-022). 같은 상태면 changed=false (C-7).
 * 호출 전 hw 행을 FOR UPDATE로 잠근 상태여야 한다 (대상 행 → 요약 행 순서).
 */
export async function setCheck(
  q: Q,
  p: { familyId: string; hw: Row; done: boolean; actor: Actor; messageToChild?: string },
): Promise<{ changed: boolean; debtCreated: number }> {
  const { hw } = p
  if (hw.status === 'EXCLUDED') throw new AppError('INVALID_STATE', { message: '제외된 숙제입니다. 제외를 취소한 뒤 체크해 주세요.' })
  const target = p.done ? 'DONE' : 'TODO'
  if (hw.status === target) return { changed: false, debtCreated: 0 }

  const seq = await bumpSeq(q, hw.id)
  let debtCreated = 0
  if (p.done) {
    await q`
      update homeworks set status = 'DONE', checked_at = now(),
        checked_by_child_id = ${p.actor.type === 'CHILD' ? p.actor.id ?? null : null},
        checked_by_guardian_id = ${p.actor.type === 'GUARDIAN' ? p.actor.id ?? null : null}
      where id = ${hw.id}`
    await applyLedger(q, {
      familyId: p.familyId, childId: hw.childId, type: 'HW_EARN', requested: hw.points,
      key: `HW:${hw.id}:${seq}`, reason: `${hw.title} 완료`, ref: { homeworkId: hw.id }, actor: p.actor,
    })
  } else {
    await q`
      update homeworks set status = 'TODO', checked_at = null, checked_by_child_id = null, checked_by_guardian_id = null
      where id = ${hw.id}`
    const net = await netEarned(q, hw.id)
    if (net > 0) {
      const r = await applyLedger(q, {
        familyId: p.familyId, childId: hw.childId, type: 'HW_REVOKE', requested: net,
        key: `HW:${hw.id}:${seq}`, reason: `${hw.title} 완료 취소`, ref: { homeworkId: hw.id }, actor: p.actor,
        showToChild: false,
      })
      debtCreated = r.debtCreated
    }
  }

  await logChange(q, {
    familyId: p.familyId, type: 'CHECK', targetId: hw.id,
    summary: `${hw.title}${p.done ? '을(를) 완료로 바꿈' : '을(를) 미완료로 바꿈'}`,
    before: { status: hw.status }, after: { status: target, ...(p.messageToChild ? { messageToChild: p.messageToChild } : {}) },
    actor: p.actor,
  })

  // 보호자가 바꾼 경우 아이에게 알림 (API-038)
  if (p.actor.type === 'GUARDIAN') {
    const who = actorName(p.actor)
    const base = p.done ? kidNotice.checkDone(who, hw.title) : kidNotice.checkRedo(who, hw.title)
    await notifyChild(q, {
      familyId: p.familyId, childId: hw.childId, type: 'CHECK_CHANGED',
      text: p.messageToChild ? `${base} "${p.messageToChild}"` : base, link: '/kid', dedupeKey: `CHECK_CHANGED:${hw.id}:${seq}`,
    })
  }
  return { changed: true, debtCreated }
}

/** 완료 숙제의 포인트 값을 바꾸면 차액만큼 적립/회수 (API-030) */
export async function syncDonePoints(q: Q, p: { familyId: string; hw: Row; newPoints: number; actor: Actor }): Promise<number> {
  const net = await netEarned(q, p.hw.id)
  const diff = p.newPoints - net
  if (diff === 0) return 0
  const seq = await bumpSeq(q, p.hw.id)
  const r = await applyLedger(q, {
    familyId: p.familyId, childId: p.hw.childId, type: diff > 0 ? 'HW_EARN' : 'HW_REVOKE', requested: Math.abs(diff),
    key: `HW:${p.hw.id}:${seq}`, reason: `${p.hw.title} 포인트 변경`, ref: { homeworkId: p.hw.id }, actor: p.actor,
    showToChild: diff > 0,
  })
  return r.debtCreated
}

/** 완료 숙제를 포인트 회수와 함께 미완료 상태로 되돌리기 위한 내부 도우미 (제외·삭제 공용) */
async function revokeIfDone(q: Q, familyId: string, hw: Row, actor: Actor, reason: string): Promise<number> {
  if (hw.status !== 'DONE') return 0
  const seq = await bumpSeq(q, hw.id)
  const net = await netEarned(q, hw.id)
  if (net <= 0) return 0
  const r = await applyLedger(q, {
    familyId, childId: hw.childId, type: 'HW_REVOKE', requested: net,
    key: `HW:${hw.id}:${seq}`, reason, ref: { homeworkId: hw.id }, actor, showToChild: false,
  })
  return r.debtCreated
}

export async function excludeHomework(q: Q, familyId: string, hw: Row, reason: string | undefined, actor: Actor): Promise<void> {
  if (hw.status === 'EXCLUDED') return
  await revokeIfDone(q, familyId, hw, actor, `${hw.title} 제외`)
  await q`
    update homeworks set status = 'EXCLUDED', exclude_reason = ${reason || null},
      checked_at = null, checked_by_child_id = null, checked_by_guardian_id = null where id = ${hw.id}`
  await logChange(q, { familyId, type: 'HOMEWORK', targetId: hw.id, summary: `${eulReul(hw.title)} 제외함`, before: { status: hw.status }, after: { status: 'EXCLUDED', reason: reason ?? null }, actor })
}

export async function unexcludeHomework(q: Q, familyId: string, hw: Row, actor: Actor): Promise<void> {
  if (hw.status !== 'EXCLUDED') throw new AppError('INVALID_STATE', { message: '제외 상태가 아닙니다.' })
  await q`update homeworks set status = 'TODO', exclude_reason = null where id = ${hw.id}`
  await logChange(q, { familyId, type: 'HOMEWORK', targetId: hw.id, summary: `${eulReul(hw.title)} 제외 취소`, before: { status: 'EXCLUDED' }, after: { status: 'TODO' }, actor })
}

/** 못 한 숙제를 다른 날로 옮긴다. 이름·과목·분량·별은 그대로, 날짜만 바뀐다. 호출 전 hw 행을 잠근 상태여야 한다 */
export async function moveHomework(q: Q, familyId: string, hw: Row, toDate: string, actor: Actor): Promise<void> {
  const today = todayKst()
  if (hw.seriesId) throw new AppError('INVALID_STATE', { message: '반복 숙제는 다음 반복분과 겹쳐서 옮길 수 없어요.' })
  if (hw.status !== 'TODO') throw new AppError('INVALID_STATE', { message: '완료했거나 제외한 숙제는 옮길 수 없어요.' })
  if (hw.dueDate > today) throw new AppError('INVALID_STATE', { message: '아직 날짜가 되지 않은 숙제예요.' })
  if (toDate < today || toDate <= hw.dueDate) throw new AppError('VALIDATION_ERROR', { fields: { toDate: '원래 날짜보다 뒤, 오늘 이후 날짜를 골라 주세요.' } })
  if (diffDays(toDate, today) > 366) throw new AppError('VALIDATION_ERROR', { fields: { toDate: '1년 안의 날짜를 골라 주세요.' } })
  await q`update homeworks set due_date = ${toDate}, start_date = null where id = ${hw.id}`
  await logChange(q, {
    familyId, type: 'HOMEWORK', targetId: hw.id, summary: `${eulReul(hw.title)} ${hw.dueDate}에서 ${toDate}로 옮김`,
    before: { dueDate: hw.dueDate }, after: { action: 'MOVE', fromDate: hw.dueDate, toDate }, actor,
  })
}

/** 논리 삭제 (D-5): 완료였다면 회수, 연결된 칭찬은 물리 삭제 */
export async function deleteHomework(q: Q, familyId: string, hw: Row, actor: Actor): Promise<void> {
  await revokeIfDone(q, familyId, hw, actor, `${hw.title} 삭제`)
  await q`delete from cheers where homework_id = ${hw.id}`
  await q`update homeworks set deleted_at = now() where id = ${hw.id}`
  await logChange(q, { familyId, type: 'HOMEWORK', targetId: hw.id, summary: `${eulReul(hw.title)} 삭제함`, before: { title: hw.title, dueDate: hw.dueDate, status: hw.status }, actor })
}
