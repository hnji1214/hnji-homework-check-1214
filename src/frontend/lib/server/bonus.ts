// 보너스 규칙·기간·판정 (F-028~F-031, D-6~D-8, 6.6)
import { db, transaction, type Q, type Row } from './db'
import { AppError } from '../shared/errors'
import { addDays, dateKst, mondayOf, monthEnd, monthStart, todayKst } from './time'
import { applyLedger, netBonus } from './points'
import { logChange, type Actor } from './audit'
import { notifyChild, notifyGuardians } from './notify'
import { kidNotice } from './kid-text'

export type Period = { start: string; end: string }

/** 규칙 유형별로 date가 속한 기간 계산. CUSTOM은 범위 밖이면 null */
export function periodFor(date: string, rule: Row): Period | null {
  switch (rule.periodType) {
    case 'WEEKLY': { const s = mondayOf(date); return { start: s, end: addDays(s, 6) } }
    case 'MONTHLY': return { start: monthStart(date), end: monthEnd(date) }
    case 'CUSTOM':
      return rule.customStart && rule.customEnd && date >= rule.customStart && date <= rule.customEnd
        ? { start: rule.customStart, end: rule.customEnd } : null
    default: return null
  }
}

/** date 기준 적용 규칙: effective_from <= date 중 가장 최근 행 (D-6) */
export async function ruleAt(q: Q, familyId: string, date: string): Promise<Row | null> {
  const [r] = await q`
    select * from bonus_rules where family_id = ${familyId} and effective_from <= ${date}
    order by effective_from desc limit 1`
  return r ?? null
}

export async function nextRule(q: Q, familyId: string, today: string): Promise<Row | null> {
  const [r] = await q`
    select * from bonus_rules where family_id = ${familyId} and effective_from > ${today}
    order by effective_from asc limit 1`
  return r ?? null
}

export async function periodStats(q: Q, childId: string, start: string, end: string) {
  const [s] = await q`
    select count(*)::int as total,
           count(*) filter (where status = 'DONE')::int as done,
           count(*) filter (where status = 'EXCLUDED')::int as excluded
    from homeworks where child_id = ${childId} and deleted_at is null and due_date between ${start} and ${end}`
  return s as { total: number; done: number; excluded: number }
}

const round1 = (n: number) => Math.round(n * 10) / 10

/** 판정 규칙: RATE는 완료/(전체-제외)*100 >= 기준, COUNT는 완료 개수 >= 기준 */
export function evaluate(stats: { total: number; done: number; excluded: number }, type: string, value: number) {
  const denom = stats.total - stats.excluded
  const rate = denom > 0 ? round1((stats.done / denom) * 100) : null
  if (denom === 0) return { result: 'NO_HOMEWORK' as const, rate }
  const achieved = type === 'RATE' ? (stats.done * 100) / denom >= value : stats.done >= value
  return { result: achieved ? ('ACHIEVED' as const) : ('NOT_ACHIEVED' as const), rate }
}

/** 진행 중 기간 행을 보장 (D-8). 같은 (child, start)는 한 번만 생성 */
export async function ensurePeriod(q: Q, familyId: string, childId: string, per: Period): Promise<Row> {
  await q`
    insert into bonus_periods (family_id, child_id, period_start, period_end)
    values (${familyId}, ${childId}, ${per.start}, ${per.end})
    on conflict (child_id, period_start) do nothing`
  const [row] = await q`select * from bonus_periods where child_id = ${childId} and period_start = ${per.start}`
  return row
}

/** F-029 진행률. 규칙이 꺼져 있으면 { enabled: false } */
export async function bonusProgress(q: Q, familyId: string, childId: string, today: string): Promise<Record<string, unknown>> {
  const rule = await ruleAt(q, familyId, today)
  if (!rule || !rule.enabled) return { enabled: false }
  const per = periodFor(today, rule)
  if (!per) return { enabled: false }
  const row = await ensurePeriod(q, familyId, childId, per)
  const st = await periodStats(q, childId, row.periodStart, row.periodEnd)
  const denom = st.total - st.excluded
  const rate = denom > 0 ? round1((st.done / denom) * 100) : null
  const goal = rule.criteriaType === 'RATE' ? Math.ceil((denom * rule.criteriaValue) / 100) : rule.criteriaValue
  const remainingToGoal = Math.max(0, goal - st.done)
  const achievable = rule.criteriaType === 'RATE' ? denom > 0 : denom >= rule.criteriaValue
  return {
    enabled: true,
    period: { id: row.id, start: row.periodStart, end: row.periodEnd },
    criteria: { type: rule.criteriaType, value: rule.criteriaValue },
    bonusPoints: rule.bonusPoints,
    total: st.total, done: st.done, excluded: st.excluded,
    rate, remainingToGoal, achievable,
  }
}

// ---------------------------------------------------------------------------
// 판정
// ---------------------------------------------------------------------------

async function payBonus(tx: Q, p: { familyId: string; childId: string; period: Row; points: number; actor: Actor; reason: string }) {
  const [u] = await tx`update bonus_periods set ledger_seq = ledger_seq + 1 where id = ${p.period.id} returning ledger_seq`
  await applyLedger(tx, {
    familyId: p.familyId, childId: p.childId, type: 'BONUS', requested: p.points,
    key: `BONUS:${p.period.id}:${u.ledgerSeq}`, reason: p.reason, ref: { bonusPeriodId: p.period.id }, actor: p.actor,
  })
  await tx`update bonus_periods set paid_points = ${p.points} where id = ${p.period.id}`
}

async function revokeBonus(tx: Q, p: { familyId: string; childId: string; period: Row; actor: Actor; reason: string }) {
  const net = await netBonus(tx, p.period.id)
  const [u] = await tx`update bonus_periods set ledger_seq = ledger_seq + 1 where id = ${p.period.id} returning ledger_seq`
  if (net > 0) {
    await applyLedger(tx, {
      familyId: p.familyId, childId: p.childId, type: 'BONUS_REVOKE', requested: net,
      key: `BONUS:${p.period.id}:${u.ledgerSeq}`, reason: p.reason, ref: { bonusPeriodId: p.period.id },
      actor: p.actor, showToChild: false,
    })
  }
  await tx`update bonus_periods set paid_points = 0 where id = ${p.period.id}`
}

/** 종료된 PENDING 기간 1건 판정 (SKIP LOCKED로 중복 판정 방지, 6.6). 판정했으면 true */
async function judgeOne(familyId: string, periodId: string): Promise<boolean> {
  return transaction(async (tx) => {
    const [p] = await tx`select * from bonus_periods where id = ${periodId} and result = 'PENDING' for update skip locked`
    if (!p) return false
    const rule = await ruleAt(tx, familyId, p.periodEnd)
    if (!rule || !rule.enabled) {
      // 꺼진 상태로 끝난 기간은 판정하지 않는다 (F-028)
      await tx`delete from bonus_periods where id = ${p.id} and not exists (select 1 from point_ledger where bonus_period_id = ${p.id})`
      return false
    }
    const st = await periodStats(tx, p.childId, p.periodStart, p.periodEnd)
    const ev = evaluate(st, rule.criteriaType, rule.criteriaValue)
    await tx`
      update bonus_periods set result = ${ev.result}, rule_id = ${rule.id}, criteria_type = ${rule.criteriaType},
        criteria_value = ${rule.criteriaValue}, bonus_points = ${rule.bonusPoints},
        total_count = ${st.total}, done_count = ${st.done}, excluded_count = ${st.excluded},
        rate = ${ev.rate}, judged_at = now(), updated_at = now()
      where id = ${p.id}`
    const system: Actor = { type: 'SYSTEM', name: '시스템' }
    if (ev.result === 'ACHIEVED') {
      await payBonus(tx, { familyId, childId: p.childId, period: p, points: rule.bonusPoints, actor: system, reason: '보너스 달성' })
      await notifyChild(tx, { familyId, childId: p.childId, type: 'BONUS_RESULT', text: kidNotice.bonus(rule.bonusPoints), link: '/kid', dedupeKey: `BONUS_RESULT:${p.id}` })
    }
    if (ev.result !== 'NO_HOMEWORK') {
      const label = ev.result === 'ACHIEVED' ? `보너스 ${rule.bonusPoints}포인트 지급` : '목표 미달성'
      await notifyGuardians(tx, { familyId, type: 'BONUS_RESULT', text: `${p.periodStart} ~ ${p.periodEnd} 보너스 판정: ${label}`, link: '/parent', dedupeKey: `BONUS_RESULT:${p.id}` })
    }
    await logChange(tx, { familyId, type: 'BONUS', targetId: p.id, summary: `${p.periodStart}~${p.periodEnd} 보너스 판정: ${ev.result}`, after: { result: ev.result, rate: ev.rate }, actor: system })
    // 직접 지정(CUSTOM) 기간은 판정 후 규칙을 끈다 (F-028)
    if (rule.periodType === 'CUSTOM') {
      await tx`
        insert into bonus_rules (family_id, enabled, period_type, criteria_type, criteria_value, bonus_points, effective_from)
        values (${familyId}, false, 'WEEKLY', ${rule.criteriaType}, ${rule.criteriaValue}, ${rule.bonusPoints}, ${addDays(p.periodEnd, 1)})
        on conflict (family_id, effective_from) do nothing`
    }
    return true
  })
}

/** 접속이 없어 기간 행이 없는 종료 기간을 규칙으로 계산해 만든다 (최대 100개 기간) */
async function materializeEnded(q: Q, familyId: string, child: Row, today: string): Promise<void> {
  const rules = await q`select * from bonus_rules where family_id = ${familyId} order by effective_from asc`
  const first = rules.find((r) => r.enabled)
  if (!first) return
  const childFrom = dateKst(child.createdAt)
  let d: string = first.effectiveFrom
  for (let i = 0; i < 100 && d < today; i++) {
    const rule = [...rules].reverse().find((r) => r.effectiveFrom <= d)
    const per = rule && rule.enabled ? periodFor(d, rule) : null
    if (!per) {
      const nxt = rules.find((r) => r.effectiveFrom > d)
      if (!nxt) return
      d = nxt.effectiveFrom
      continue
    }
    if (per.end >= today) return // 진행 중 기간은 진행률 조회 때 만든다
    if (per.end >= childFrom) await ensurePeriod(q, familyId, child.id, per)
    d = addDays(per.end, 1)
  }
}

/** 공통 동작 1: 종료됐지만 판정 안 된 기간을 오래된 순서로 판정. 판정 건수 반환 */
export async function judgePending(familyId: string): Promise<number> {
  const q = db()
  const [any] = await q`select 1 as x from bonus_rules where family_id = ${familyId} and enabled limit 1`
  if (!any) return 0
  const today = todayKst()
  let judged = 0
  for (const child of await q`select id, created_at from children where family_id = ${familyId}`) {
    await materializeEnded(q, familyId, child, today)
    const pending = await q`
      select id from bonus_periods where child_id = ${child.id} and result = 'PENDING' and period_end < ${today}
      order by period_start asc`
    for (const p of pending) if (await judgeOne(familyId, p.id)) judged++
  }
  return judged
}

/** 판정 실패는 본 요청을 막지 않는다 (8.2-8). 다음 요청에서 재시도 */
export async function judgePendingSafe(familyId: string): Promise<void> {
  try {
    await judgePending(familyId)
  } catch (e) {
    console.error('[bonus] judge failed', e instanceof Error ? e.message : e)
  }
}

// ---------------------------------------------------------------------------
// 재판정·직접 수정 (F-031)
// ---------------------------------------------------------------------------

async function lockPeriod(tx: Q, familyId: string, id: string): Promise<Row> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new AppError('NOT_FOUND')
  const [p] = await tx`select * from bonus_periods where id = ${id} and family_id = ${familyId} for update`
  if (!p) throw new AppError('NOT_FOUND')
  if (p.result === 'PENDING') throw new AppError('INVALID_STATE', { message: '아직 판정되지 않은 기간입니다.' })
  return p
}

export async function rejudgePeriod(familyId: string, id: string, guardian: { id: string; name: string }) {
  return transaction(async (tx) => {
    const p = await lockPeriod(tx, familyId, id)
    const actor: Actor = { type: 'GUARDIAN', id: guardian.id, name: guardian.name }
    const st = await periodStats(tx, p.childId, p.periodStart, p.periodEnd)
    const type = p.criteriaType ?? 'RATE'
    const value = p.criteriaValue ?? 80
    const points = p.bonusPoints ?? 0
    const ev = evaluate(st, type, value)
    const wasPaid = p.paidPoints > 0
    await tx`
      update bonus_periods set result = ${ev.result}, total_count = ${st.total}, done_count = ${st.done},
        excluded_count = ${st.excluded}, rate = ${ev.rate}, overridden = false,
        judged_by_guardian_id = ${guardian.id}, judged_at = now(), updated_at = now()
      where id = ${p.id}`
    let changed = ev.result !== p.result
    if (ev.result === 'ACHIEVED' && !wasPaid && points > 0) {
      await payBonus(tx, { familyId, childId: p.childId, period: p, points, actor, reason: '보너스 재판정 지급' })
      await notifyChild(tx, { familyId, childId: p.childId, type: 'BONUS_RESULT', text: kidNotice.bonus(points), link: '/kid', dedupeKey: `BONUS_RESULT:${p.id}:${p.ledgerSeq + 1}` })
      changed = true
    } else if (ev.result !== 'ACHIEVED' && wasPaid) {
      await revokeBonus(tx, { familyId, childId: p.childId, period: p, actor, reason: '보너스 재판정 회수' })
      changed = true
    }
    await logChange(tx, { familyId, type: 'BONUS', targetId: p.id, summary: `보너스 재판정: ${ev.result}`, before: { result: p.result, paid: p.paidPoints }, after: { result: ev.result }, actor })
    const [row] = await tx`select bp.*, g.display_name as judged_by_name from bonus_periods bp left join guardians g on g.id = bp.judged_by_guardian_id where bp.id = ${p.id}`
    return { period: row, changed, childId: p.childId as string }
  })
}

export async function overridePeriod(familyId: string, id: string, action: 'PAY' | 'REVOKE', reason: string, guardian: { id: string; name: string }) {
  return transaction(async (tx) => {
    const p = await lockPeriod(tx, familyId, id)
    const actor: Actor = { type: 'GUARDIAN', id: guardian.id, name: guardian.name }
    let changed = false
    if (action === 'PAY' && p.paidPoints === 0) {
      const points = p.bonusPoints ?? (await ruleAt(tx, familyId, p.periodEnd))?.bonusPoints ?? 0
      if (points > 0) {
        await payBonus(tx, { familyId, childId: p.childId, period: p, points, actor, reason: `보너스 직접 지급: ${reason}` })
        await notifyChild(tx, { familyId, childId: p.childId, type: 'BONUS_RESULT', text: kidNotice.bonus(points), link: '/kid', dedupeKey: `BONUS_RESULT:${p.id}:${p.ledgerSeq + 1}` })
        changed = true
      }
    } else if (action === 'REVOKE' && p.paidPoints > 0) {
      await revokeBonus(tx, { familyId, childId: p.childId, period: p, actor, reason: `보너스 직접 회수: ${reason}` })
      changed = true
    }
    if (changed) {
      await tx`
        update bonus_periods set result = ${action === 'PAY' ? 'ACHIEVED' : 'NOT_ACHIEVED'}, overridden = true,
          judged_by_guardian_id = ${guardian.id}, updated_at = now() where id = ${p.id}`
      await logChange(tx, { familyId, type: 'BONUS', targetId: p.id, summary: `보너스 직접 ${action === 'PAY' ? '지급' : '회수'}: ${reason}`, before: { result: p.result, paid: p.paidPoints }, actor })
    }
    const [row] = await tx`select bp.*, g.display_name as judged_by_name from bonus_periods bp left join guardians g on g.id = bp.judged_by_guardian_id where bp.id = ${p.id}`
    return { period: row, changed, childId: p.childId as string }
  })
}
