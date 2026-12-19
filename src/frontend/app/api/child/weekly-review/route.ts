// API-068 주간 돌아보기: 미완료 수는 응답에 넣지 않는다 (F-039)
import { api, ok } from '@/lib/server/http'
import { db } from '@/lib/server/db'
import { AppError } from '@/lib/shared/errors'
import { addDays, dateKst, isValidDate, isoWeekday, kstIso, mondayOf, todayKst } from '@/lib/server/time'
import { weeklyHeadline } from '@/lib/server/kid-text'
import { weekStates } from '@/lib/server/week'

export const GET = api('kid', async (c) => {
  const q = db()
  const kid = c.kid!
  const param = c.query.get('weekStart')
  if (param && (!isValidDate(param) || isoWeekday(param) !== 1)) throw new AppError('VALIDATION_ERROR', { fields: { weekStart: '월요일 날짜여야 해요.' } })
  const weekStart = param ?? mondayOf(todayKst())
  const weekEnd = addDays(weekStart, 6)
  const [fam] = await q`select created_at from families where id = ${kid.familyId}`
  const firstWeek = mondayOf(dateKst(fam.createdAt))
  if (weekStart < firstWeek) throw new AppError('BAD_REQUEST', { message: '가족을 만들기 전 주는 볼 수 없어요.', kidMessage: '그때는 아직 기록이 없어' })

  const bySubject = await q`
    select s.name, s.icon, count(*)::int as done_count
    from homeworks h join subjects s on s.id = h.subject_id
    where h.child_id = ${kid.childId} and h.deleted_at is null and h.status = 'DONE' and h.due_date between ${weekStart} and ${weekEnd}
    group by s.id, s.name, s.icon, s.sort_order order by done_count desc, s.sort_order`
  // 그 주에 늘고 줄어든 별을 모두 합친다: 선물로 바꾼 별, 차감된 별, 맡겨 둔 별(신청 중)은 빼서 홈의 '내 별'과 같은 기준으로 센다
  const [st] = await q`
    select (
      (select coalesce(sum(applied_to_balance), 0) from point_ledger where child_id = ${kid.childId}
        and (created_at at time zone 'Asia/Seoul')::date between ${weekStart} and ${weekEnd})
      - (select coalesce(sum(cost), 0) from exchanges where child_id = ${kid.childId} and status = 'REQUESTED'
        and (requested_at at time zone 'Asia/Seoul')::date between ${weekStart} and ${weekEnd})
    )::int as stars`
  const cheers = await q`
    select message, author_name, created_at from cheers where child_id = ${kid.childId}
      and (created_at at time zone 'Asia/Seoul')::date between ${weekStart} and ${weekEnd} order by created_at desc limit 20`
  const doneCount = bySubject.reduce((s, r) => s + r.doneCount, 0)
  const stars = Math.max(st.stars, 0)
  return ok({
    weekStart, weekEnd, doneCount,
    days: await weekStates(q, kid.childId, weekStart),
    bySubject: bySubject.map((r) => ({ name: r.name, icon: r.icon, doneCount: r.doneCount })),
    starsEarned: stars,
    cheers: cheers.map((x) => ({ message: x.message, authorName: x.authorName, createdAt: kstIso(x.createdAt) })),
    headline: weeklyHeadline(doneCount, stars, cheers.length),
    hasPrevious: addDays(weekStart, -7) >= firstWeek,
  })
})
