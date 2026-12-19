// API-041 아이 체크·해제 (마감 지난 숙제는 PAST_DUE, 즉시 달성 인정)
import { z } from 'zod'
import { api, ok } from '@/lib/server/http'
import { transaction } from '@/lib/server/db'
import { AppError } from '@/lib/shared/errors'
import { getHomework, setCheck } from '@/lib/server/homework'
import { activeOn } from '@/lib/server/serialize'
import { getSummary } from '@/lib/server/points'
import { bonusProgress } from '@/lib/server/bonus'
import { KID_TEXT, MILESTONES, praise } from '@/lib/server/kid-text'
import { streakInfo } from '@/lib/server/stats'
import { todayKst } from '@/lib/server/time'

export const PUT = api<{ id: string }>('kid', async (c) => {
  const b = await c.parse(z.object({ done: z.boolean({ required_error: '완료 여부를 보내 주세요.', invalid_type_error: '완료 여부를 보내 주세요.' }) }))
  const kid = c.kid!
  const today = todayKst()
  return transaction(async (tx) => {
    let hw
    try {
      hw = await getHomework(tx, kid.familyId, c.params.id, true)
    } catch {
      throw new AppError('NOT_FOUND', { kidMessage: KID_TEXT.homeworkNotFound })
    }
    if (hw.childId !== kid.childId || hw.status === 'EXCLUDED') throw new AppError('NOT_FOUND', { kidMessage: KID_TEXT.homeworkNotFound })
    if (hw.dueDate < today) throw new AppError('PAST_DUE', { kidMessage: KID_TEXT.pastDue })
    const r = await setCheck(tx, { familyId: kid.familyId, hw, done: b.done, actor: { type: 'CHILD', id: kid.childId, name: kid.name } })

    // 꼭 오늘 해야 하는 것(must)과 오늘 보이는 전체(기간 숙제 포함)
    const [left] = await tx`
      select count(*) filter (where h.status <> 'DONE')::int as remaining, count(*) filter (where h.due_date = ${today})::int as must,
             count(*) filter (where h.due_date = ${today} and h.status <> 'DONE')::int as must_left from homeworks h
      where h.child_id = ${kid.childId} and h.deleted_at is null and h.status <> 'EXCLUDED' and ${activeOn(tx, today)}`
    const isToday = (hw.startDate ?? hw.dueDate) <= today
    // 기간 숙제가 남아 있어도 오늘 꼭 할 숙제를 다 하면 축하한다
    const allDone = b.done && isToday && (left.remaining === 0 || (hw.dueDate === today && left.must > 0 && left.mustLeft === 0))
    let milestone: { streakDays: number } | null = null
    if (allDone && r.changed && hw.dueDate === today) {
      const s = await streakInfo(tx, kid.childId, today)
      if (MILESTONES.includes(s.current)) milestone = { streakDays: s.current }
    }
    return ok({
      homeworkId: hw.id, done: b.done, changed: r.changed,
      earned: b.done && r.changed ? hw.points : 0,
      praise: b.done ? praise(hw.points, left.remaining, allDone) : null,
      remaining: left.remaining, allDone, milestone,
      stars: await getSummary(tx, kid.childId, true),
      bonus: await bonusProgress(tx, kid.familyId, kid.childId, today),
    })
  })
})
