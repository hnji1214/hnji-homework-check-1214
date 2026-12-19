// API-030 숙제 수정·날짜 옮기기 / API-031 숙제 삭제
import { z } from 'zod'
import { api, ok } from '@/lib/server/http'
import { transaction } from '@/lib/server/db'
import { AppError } from '@/lib/shared/errors'
import { amount30, dateStr, points15, title30, uuid } from '@/lib/shared/schemas'
import { serializeHomework } from '@/lib/server/serialize'
import { checkedStart, deleteHomework, getHomework, inJudgedPeriod, syncDonePoints } from '@/lib/server/homework'
import { getSummary } from '@/lib/server/points'
import { logChange } from '@/lib/server/audit'

const patchSchema = z.object({
  subjectId: uuid.optional(), title: title30.optional(), amount: amount30, startDate: dateStr.nullable().optional(), dueDate: dateStr.optional(), points: points15.optional(),
})

export const PATCH = api<{ id: string }>('guardian', async (c) => {
  const b = await c.parse(patchSchema)
  const g = c.guardian!
  const actor = { type: 'GUARDIAN' as const, id: g.id, name: g.displayName }
  const out = await transaction(async (tx) => {
    const hw = await getHomework(tx, g.familyId, c.params.id, true)
    const due = b.dueDate ?? hw.dueDate
    const start = checkedStart(b.startDate === undefined ? hw.startDate : b.startDate, due)
    if (start && hw.seriesId) throw new AppError('VALIDATION_ERROR', { fields: { startDate: '반복 숙제는 기간으로 바꿀 수 없습니다.' } })
    if ((due !== hw.dueDate || start !== (hw.startDate ?? null)) && (hw.status === 'DONE' || hw.status === 'EXCLUDED')) {
      throw new AppError('INVALID_STATE', { message: '완료·제외된 숙제의 날짜는 바꿀 수 없습니다.' })
    }
    if (b.subjectId) {
      const [s] = await tx`select id from subjects where id = ${b.subjectId} and family_id = ${g.familyId}`
      if (!s) throw new AppError('NOT_FOUND', { message: '과목을 찾을 수 없습니다.' })
    }
    let debtCreated = 0
    if (b.points !== undefined && b.points !== hw.points && hw.status === 'DONE') {
      debtCreated = await syncDonePoints(tx, { familyId: g.familyId, hw, newPoints: b.points, actor })
    }
    await tx`
      update homeworks set subject_id = ${b.subjectId ?? hw.subjectId}, title = ${b.title ?? hw.title},
        amount = ${b.amount === undefined ? hw.amount : b.amount || null}, start_date = ${start}, due_date = ${due},
        points = ${b.points ?? hw.points}, is_series_exception = ${hw.seriesId ? true : hw.isSeriesException}
      where id = ${hw.id}`
    await logChange(tx, { familyId: g.familyId, type: 'HOMEWORK', targetId: hw.id, summary: `${hw.title} 숙제를 수정함`, before: { title: hw.title, startDate: hw.startDate ?? null, dueDate: hw.dueDate, points: hw.points }, after: { title: b.title ?? hw.title, startDate: start, dueDate: due, points: b.points ?? hw.points }, actor })
    const fresh = await getHomework(tx, g.familyId, hw.id)
    return { fresh, points: await getSummary(tx, hw.childId), judged: await inJudgedPeriod(tx, hw.childId, fresh.dueDate), debtCreated }
  })
  return ok({ homework: serializeHomework(out.fresh), points: out.points, inJudgedPeriod: out.judged, debtCreated: out.debtCreated })
})

export const DELETE = api<{ id: string }>('guardian', async (c) => {
  const g = c.guardian!
  const out = await transaction(async (tx) => {
    const hw = await getHomework(tx, g.familyId, c.params.id, true)
    await deleteHomework(tx, g.familyId, hw, { type: 'GUARDIAN', id: g.id, name: g.displayName })
    return { points: await getSummary(tx, hw.childId), judged: await inJudgedPeriod(tx, hw.childId, hw.dueDate) }
  })
  return ok({ points: out.points, inJudgedPeriod: out.judged })
})
