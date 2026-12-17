// API-066 보호자 리포트 (최대 366일)
import { api, ok } from '@/lib/server/http'
import { db } from '@/lib/server/db'
import { AppError } from '@/lib/shared/errors'
import { diffDays, isValidDate, monthEnd, monthStart, todayKst } from '@/lib/server/time'
import { maybeChild } from '@/lib/server/family-util'
import { rangeSummary, streakInfo, weeklyTrend } from '@/lib/server/stats'

export const GET = api('guardian', async (c) => {
  const q = db()
  const today = todayKst()
  const from = c.query.get('from') ?? monthStart(today), to = c.query.get('to') ?? monthEnd(today)
  const fields: Record<string, string> = {}
  if (!isValidDate(from)) fields.from = '시작 날짜 형식이 올바르지 않습니다.'
  if (!isValidDate(to)) fields.to = '끝 날짜 형식이 올바르지 않습니다.'
  if (!Object.keys(fields).length) {
    if (from > to) fields.to = '끝 날짜는 시작 날짜 이후여야 합니다.'
    else if (diffDays(to, from) > 365) fields.to = '조회 기간은 최대 366일입니다.'
  }
  if (Object.keys(fields).length) throw new AppError('VALIDATION_ERROR', { fields })

  const child = await maybeChild(q, c.familyId)
  if (!child) {
    return ok({ range: { from, to }, summary: { total: 0, done: 0, excluded: 0, rate: null }, bySubject: [], streak: { current: 0, best: 0 }, weeklyTrend: [], bonusResults: [], points: { earned: 0, used: 0 } })
  }
  const bySubject = await q`
    select s.id as subject_id, s.name, s.color,
           count(*)::int as total, count(*) filter (where h.status = 'DONE')::int as done,
           count(*) filter (where h.status = 'EXCLUDED')::int as excluded
    from homeworks h join subjects s on s.id = h.subject_id
    where h.child_id = ${child.id} and h.deleted_at is null and h.due_date between ${from} and ${to}
    group by s.id, s.name, s.color, s.sort_order order by s.sort_order`
  const bonus = await q`
    select id, period_start, period_end, result, paid_points from bonus_periods
    where child_id = ${child.id} and result <> 'PENDING' and period_end >= ${from} and period_start <= ${to} order by period_start`
  const [pts] = await q`
    select coalesce(sum(case type when 'HW_EARN' then requested when 'HW_REVOKE' then -requested
                                  when 'BONUS' then requested when 'BONUS_REVOKE' then -requested
                                  when 'ADJUST_PLUS' then requested when 'ADJUST_MINUS' then -requested else 0 end), 0)::int as earned,
           coalesce(sum(case type when 'EXCHANGE' then requested when 'EXCHANGE_REFUND' then -requested else 0 end), 0)::int as used
    from point_ledger where child_id = ${child.id}
      and (created_at at time zone 'Asia/Seoul')::date between ${from} and ${to}`
  return ok({
    range: { from, to },
    summary: await rangeSummary(q, child.id, from, to),
    bySubject: bySubject.map((r) => ({ subjectId: r.subjectId, name: r.name, color: r.color, total: r.total, done: r.done, excluded: r.excluded })),
    streak: await streakInfo(q, child.id, today),
    weeklyTrend: await weeklyTrend(q, child.id, today),
    bonusResults: bonus.map((b) => ({ periodId: b.id, start: b.periodStart, end: b.periodEnd, result: b.result, paidPoints: b.paidPoints })),
    points: pts,
  })
})
