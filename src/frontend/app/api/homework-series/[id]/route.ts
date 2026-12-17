// API-033 반복 숙제 수정 (ONE / FOLLOWING) / API-034 반복 숙제 삭제
import { z } from 'zod'
import { api, ok } from '@/lib/server/http'
import { transaction, type Q } from '@/lib/server/db'
import { AppError } from '@/lib/shared/errors'
import { amount30, dateStr, points15, title30, uuid, weekdaysSchema } from '@/lib/shared/schemas'
import { addDays, dateRange, diffDays, isoWeekday } from '@/lib/server/time'
import { deleteHomework, syncDonePoints } from '@/lib/server/homework'
import { logChange } from '@/lib/server/audit'

const patchSchema = z.object({
  scope: z.enum(['ONE', 'FOLLOWING'], { errorMap: () => ({ message: '수정 범위를 선택해 주세요.' }) }),
  fromDate: dateStr,
  subjectId: uuid.optional(), title: title30.optional(), amount: amount30, points: points15.optional(),
  weekdays: weekdaysSchema.optional(), endDate: dateStr.optional(),
})

async function loadSeries(tx: Q, familyId: string, id: string) {
  if (!uuid.safeParse(id).success) throw new AppError('NOT_FOUND')
  const [s] = await tx`select * from homework_series where id = ${id} and family_id = ${familyId} for update`
  if (!s) throw new AppError('NOT_FOUND')
  return s
}

export const PATCH = api<{ id: string }>('guardian', async (c) => {
  const b = await c.parse(patchSchema)
  const g = c.guardian!
  const actor = { type: 'GUARDIAN' as const, id: g.id, name: g.displayName }
  return transaction(async (tx) => {
    const ser = await loadSeries(tx, g.familyId, c.params.id)
    if (b.subjectId) {
      const [s] = await tx`select id from subjects where id = ${b.subjectId} and family_id = ${g.familyId}`
      if (!s) throw new AppError('NOT_FOUND', { message: '과목을 찾을 수 없습니다.' })
    }
    const amountVal = b.amount === undefined ? undefined : b.amount || null

    if (b.scope === 'ONE') {
      const [hw] = await tx`select * from homeworks where series_id = ${ser.id} and due_date = ${b.fromDate} and deleted_at is null for update`
      if (!hw) throw new AppError('NOT_FOUND')
      if (b.points !== undefined && b.points !== hw.points && hw.status === 'DONE') {
        await syncDonePoints(tx, { familyId: g.familyId, hw, newPoints: b.points, actor })
      }
      await tx`
        update homeworks set subject_id = ${b.subjectId ?? hw.subjectId}, title = ${b.title ?? hw.title},
          amount = ${amountVal === undefined ? hw.amount : amountVal}, points = ${b.points ?? hw.points}, is_series_exception = true
        where id = ${hw.id}`
      await logChange(tx, { familyId: g.familyId, type: 'HOMEWORK', targetId: hw.id, summary: `${hw.title} 숙제를 이 날만 수정함`, actor })
      return ok({ updatedCount: 1, skippedCount: 0 })
    }

    // FOLLOWING: fromDate 이후 미완료·제외이면서 개별 수정되지 않은 숙제에 적용
    const targets = await tx`
      select * from homeworks where series_id = ${ser.id} and due_date >= ${b.fromDate} and deleted_at is null for update`
    const eligible = targets.filter((h) => h.status !== 'DONE' && !h.isSeriesException)
    const skipped = targets.length - eligible.length
    const newWeekdays = b.weekdays ? [...new Set(b.weekdays)].sort() : (ser.weekdays as number[])
    const newEnd = b.endDate ?? ser.endDate
    if (newEnd < ser.startDate) throw new AppError('VALIDATION_ERROR', { fields: { endDate: '종료일은 시작일 이후여야 합니다.' } })
    if (diffDays(newEnd, ser.startDate) > 92) throw new AppError('VALIDATION_ERROR', { fields: { endDate: '반복 기간은 최대 3개월입니다.' } })

    const subjectId = b.subjectId ?? ser.subjectId, title = b.title ?? ser.title
    const amount = amountVal === undefined ? ser.amount : amountVal, points = b.points ?? ser.points
    let updated = 0
    const scheduleChanged = !!b.weekdays || !!b.endDate
    if (!scheduleChanged) {
      for (const h of eligible) {
        await tx`update homeworks set subject_id = ${subjectId}, title = ${title}, amount = ${amount}, points = ${points} where id = ${h.id}`
        updated++
      }
    } else {
      // 일정이 바뀌면 이후 대상 숙제를 지우고 새 요일·종료일 기준으로 다시 만든다 (완료·개별 수정 건은 보존)
      for (const h of eligible) await tx`update homeworks set deleted_at = now() where id = ${h.id}`
      const keep = new Set(targets.filter((h) => !eligible.includes(h)).map((h) => h.dueDate))
      for (const d of dateRange(b.fromDate, newEnd).filter((x) => newWeekdays.includes(isoWeekday(x)) && !keep.has(x))) {
        await tx`
          insert into homeworks (family_id, child_id, subject_id, series_id, title, amount, due_date, points, created_by_guardian_id)
          values (${g.familyId}, ${ser.childId}, ${subjectId}, ${ser.id}, ${title}, ${amount}, ${d}, ${points}, ${g.id})`
        updated++
      }
    }
    await tx`
      update homework_series set subject_id = ${subjectId}, title = ${title}, amount = ${amount}, points = ${points},
        weekdays = ${newWeekdays}::smallint[], end_date = ${newEnd} where id = ${ser.id}`
    await logChange(tx, { familyId: g.familyId, type: 'HOMEWORK', targetId: ser.id, summary: `${title} 반복 숙제를 ${b.fromDate} 이후 모두 수정함`, after: { updated, skipped }, actor })
    return ok({ updatedCount: updated, skippedCount: skipped })
  })
})

export const DELETE = api<{ id: string }>('guardian', async (c) => {
  const scope = c.query.get('scope'), fromDate = c.query.get('fromDate') ?? ''
  const fields: Record<string, string> = {}
  if (scope !== 'ONE' && scope !== 'FOLLOWING') fields.scope = '삭제 범위를 선택해 주세요.'
  if (!dateStr.safeParse(fromDate).success) fields.fromDate = '기준 날짜 형식이 올바르지 않습니다.'
  if (Object.keys(fields).length) throw new AppError('VALIDATION_ERROR', { fields })
  const g = c.guardian!
  const actor = { type: 'GUARDIAN' as const, id: g.id, name: g.displayName }
  return transaction(async (tx) => {
    const ser = await loadSeries(tx, g.familyId, c.params.id)
    if (scope === 'ONE') {
      const [hw] = await tx`select * from homeworks where series_id = ${ser.id} and due_date = ${fromDate} and deleted_at is null for update`
      if (!hw) throw new AppError('NOT_FOUND')
      await deleteHomework(tx, g.familyId, hw, actor)
      return ok({ deletedCount: 1, keptCount: 0 })
    }
    const targets = await tx`select * from homeworks where series_id = ${ser.id} and due_date >= ${fromDate} and deleted_at is null for update`
    let deleted = 0
    for (const h of targets.filter((x) => x.status !== 'DONE')) {
      await deleteHomework(tx, g.familyId, h, actor)
      deleted++
    }
    const newEnd = addDays(fromDate, -1)
    await tx`update homework_series set end_date = ${newEnd < ser.startDate ? ser.startDate : newEnd} where id = ${ser.id}`
    return ok({ deletedCount: deleted, keptCount: targets.length - deleted })
  })
})
