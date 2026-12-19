// DB 행 → API 응답 객체 변환 (JSON은 camelCase, 일시는 +09:00)
import type { Q, Row } from './db'
import { kstIso } from './time'

/** 숙제 + 과목 + 체크한 사람 이름 조인 (뒤에 where 를 붙여 사용). 미룬 횟수·직전 날짜는 변경 이력(추가 전용)에서 센다 */
export const hwSelect = (q: Q) => q`
  select h.*, s.name as subject_name, s.icon as subject_icon, s.color as subject_color,
         cc.name as checked_child_name, gg.display_name as checked_guardian_name,
         (select count(*)::int from change_logs cl
            where cl.family_id = h.family_id and cl.target_id = h.id and cl.after_data->>'action' = 'MOVE') as move_count,
         (select cl.after_data->>'fromDate' from change_logs cl
            where cl.family_id = h.family_id and cl.target_id = h.id and cl.after_data->>'action' = 'MOVE'
              and cl.after_data->>'toDate' = h.due_date::text
            order by cl.created_at desc limit 1) as moved_from
  from homeworks h
  join subjects s on s.id = h.subject_id
  left join children cc on cc.id = h.checked_by_child_id
  left join guardians gg on gg.id = h.checked_by_guardian_id`

/** 그날 보여 줄 숙제: 그날이 숙제할 날(기간이면 마지막 날)이거나, 기간 안이면서 아직 안 했거나 그날 한 숙제 */
export const activeOn = (q: Q, date: string) => q`(h.due_date = ${date} or (h.start_date <= ${date} and h.due_date > ${date}
  and (h.status <> 'DONE' or (h.checked_at at time zone 'Asia/Seoul')::date = ${date})))`

/** 교환 + 처리 보호자 이름 조인 */
export const exSelect = (q: Q) => q`
  select e.*, g.display_name as processed_by_name
  from exchanges e left join guardians g on g.id = e.processed_by_guardian_id`

export function serializeHomework(r: Row) {
  let checkedBy: { type: 'CHILD' | 'GUARDIAN'; id: string; name: string } | null = null
  if (r.checkedByChildId) checkedBy = { type: 'CHILD', id: r.checkedByChildId, name: r.checkedChildName }
  else if (r.checkedByGuardianId) checkedBy = { type: 'GUARDIAN', id: r.checkedByGuardianId, name: r.checkedGuardianName }
  return {
    id: r.id,
    subject: { id: r.subjectId, name: r.subjectName, icon: r.subjectIcon, color: r.subjectColor },
    title: r.title,
    amount: r.amount,
    startDate: r.startDate ?? null,
    dueDate: r.dueDate,
    points: r.points,
    status: r.status,
    seriesId: r.seriesId,
    isSeriesException: r.isSeriesException,
    excludeReason: r.excludeReason,
    checkedBy,
    checkedAt: kstIso(r.checkedAt),
    sortOrder: r.sortOrder,
    moveCount: r.moveCount ?? 0,
    movedFrom: r.movedFrom ?? null,
    proof: { memo: r.proofMemo, photoUrl: null },
    updatedAt: kstIso(r.updatedAt),
  }
}

export function serializeExchange(r: Row) {
  return {
    id: r.id,
    reward: { id: r.rewardId, name: r.rewardName, emoji: r.rewardEmoji, imageUrl: r.rewardImagePath ? null : null },
    cost: r.cost,
    status: r.status,
    requestedAt: kstIso(r.requestedAt),
    processedBy: r.processedByGuardianId ? { id: r.processedByGuardianId, name: r.processedByName ?? null } : null,
    processedAt: kstIso(r.processedAt),
    messageToChild: r.messageToChild,
  }
}

export function serializeLedger(r: Row) {
  const kind = r.homeworkId ? 'HOMEWORK' : r.exchangeId ? 'EXCHANGE' : r.bonusPeriodId ? 'BONUS' : null
  return {
    id: r.id,
    type: r.type,
    requested: r.requested,
    appliedToBalance: r.appliedToBalance,
    appliedToDebt: r.appliedToDebt,
    balanceAfter: r.balanceAfter,
    reason: r.reason,
    ref: kind ? { kind, id: r.homeworkId ?? r.exchangeId ?? r.bonusPeriodId, deleted: r.refDeleted ?? false } : null,
    actor: { type: r.actorType, id: r.actorChildId ?? r.actorGuardianId ?? null, name: r.actorName },
    createdAt: kstIso(r.createdAt),
  }
}

export function serializeReward(r: Row) {
  return {
    id: r.id, name: r.name, cost: r.cost, emoji: r.emoji, imageUrl: null,
    description: r.description, soldOut: r.soldOut, sortOrder: r.sortOrder,
    pendingCount: r.pendingCount ?? 0,
  }
}

export function serializeRule(r: Row | undefined | null) {
  if (!r) return null
  return {
    id: r.id, enabled: r.enabled, periodType: r.periodType,
    customStart: r.customStart, customEnd: r.customEnd,
    criteriaType: r.criteriaType, criteriaValue: r.criteriaValue,
    bonusPoints: r.bonusPoints, effectiveFrom: r.effectiveFrom,
  }
}

export function serializePeriod(r: Row) {
  return {
    id: r.id,
    start: r.periodStart,
    end: r.periodEnd,
    criteria: r.criteriaType ? { type: r.criteriaType, value: r.criteriaValue } : null,
    total: r.totalCount, done: r.doneCount, excluded: r.excludedCount, rate: r.rate,
    result: r.result,
    paidPoints: r.paidPoints,
    judgedAt: kstIso(r.judgedAt),
    judgedBy: r.judgedByGuardianId ? (r.judgedByName ?? 'GUARDIAN') : 'SYSTEM',
    overridden: r.overridden,
  }
}

/** 이메일 마스킹: 앞 1글자 + *** */
export function maskEmail(email: string): string {
  const [local, domain] = email.split('@')
  return `${local.slice(0, 1)}***@${domain ?? ''}`
}

/** 커서 인코딩 (시각 문자열 + id) */
export const encodeCursor = (ts: string, id: string) => Buffer.from(`${ts}|${id}`).toString('base64url')
export function decodeCursor(c: string | null): { ts: string; id: string } | null {
  if (!c) return null
  try {
    const [ts, id] = Buffer.from(c, 'base64url').toString().split('|')
    return ts && id ? { ts, id } : null
  } catch {
    return null
  }
}
export function pageLimit(v: string | null): number {
  const n = Number(v ?? 20)
  return Number.isInteger(n) ? Math.min(Math.max(n, 1), 50) : 20
}
