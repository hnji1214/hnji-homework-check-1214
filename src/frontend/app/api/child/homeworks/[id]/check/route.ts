// API-041 아이 체크·해제 (마감 지난 숙제는 PAST_DUE, 즉시 달성 인정)
import { z } from 'zod'
import { api, ok } from '@/lib/server/http'
import { transaction } from '@/lib/server/db'
import { AppError } from '@/lib/shared/errors'
import { getHomework, setCheck } from '@/lib/server/homework'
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

    const [left] = await tx`
      select count(*) filter (where status <> 'DONE')::int as remaining, count(*)::int as total from homeworks
      where child_id = ${kid.childId} and deleted_at is null and status <> 'EXCLUDED' and due_date = ${today}`
    const allDone = b.done && hw.dueDate === today && left.total > 0 && left.remaining === 0
    let milestone: { streakDays: number } | null = null
    if (allDone && r.changed) {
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
