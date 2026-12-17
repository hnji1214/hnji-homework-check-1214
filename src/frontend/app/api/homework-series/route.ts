// API-032 반복 숙제 등록
import { z } from 'zod'
import { api, ok } from '@/lib/server/http'
import { transaction } from '@/lib/server/db'
import { AppError } from '@/lib/shared/errors'
import { amount30, dateStr, points15, title30, uuid, weekdaysSchema } from '@/lib/shared/schemas'
import { dateRange, diffDays, isoWeekday } from '@/lib/server/time'
import { logChange } from '@/lib/server/audit'
import { primaryChild } from '@/lib/server/family-util'

const schema = z.object({
  subjectId: uuid, title: title30, amount: amount30, points: points15.optional(),
  weekdays: weekdaysSchema, startDate: dateStr, endDate: dateStr,
})

export const POST = api('guardian', async (c) => {
  const b = await c.parse(schema)
  const g = c.guardian!
  if (b.endDate < b.startDate) throw new AppError('VALIDATION_ERROR', { fields: { endDate: '종료일은 시작일 이후여야 합니다.' } })
  if (diffDays(b.endDate, b.startDate) > 92) throw new AppError('VALIDATION_ERROR', { fields: { endDate: '반복 기간은 최대 3개월입니다.' } })
  const wd = [...new Set(b.weekdays)].sort()
  const dates = dateRange(b.startDate, b.endDate).filter((d) => wd.includes(isoWeekday(d)))
  if (dates.length === 0) throw new AppError('VALIDATION_ERROR', { fields: { weekdays: '선택한 요일에 해당하는 날짜가 없습니다.' } })

  const out = await transaction(async (tx) => {
    const [s] = await tx`select id, hidden from subjects where id = ${b.subjectId} and family_id = ${g.familyId}`
    if (!s) throw new AppError('NOT_FOUND', { message: '과목을 찾을 수 없습니다.' })
    if (s.hidden) throw new AppError('VALIDATION_ERROR', { fields: { subjectId: '숨긴 과목에는 숙제를 등록할 수 없습니다.' } })
    const child = await primaryChild(tx, g.familyId)
    const [ser] = await tx`
      insert into homework_series (family_id, child_id, subject_id, title, amount, points, weekdays, start_date, end_date, created_by_guardian_id)
      values (${g.familyId}, ${child.id}, ${b.subjectId}, ${b.title}, ${b.amount || null}, ${b.points ?? 1}, ${wd}::smallint[], ${b.startDate}, ${b.endDate}, ${g.id})
      returning id`
    for (const d of dates) {
      await tx`
        insert into homeworks (family_id, child_id, subject_id, series_id, title, amount, due_date, points, created_by_guardian_id)
        values (${g.familyId}, ${child.id}, ${b.subjectId}, ${ser.id}, ${b.title}, ${b.amount || null}, ${d}, ${b.points ?? 1}, ${g.id})`
    }
    await logChange(tx, { familyId: g.familyId, type: 'HOMEWORK', targetId: ser.id, summary: `${b.title} 반복 숙제 ${dates.length}개를 등록함`, after: { weekdays: wd, startDate: b.startDate, endDate: b.endDate }, actor: { type: 'GUARDIAN', id: g.id, name: g.displayName } })
    return ser
  })
  return ok({ series: { id: out.id, weekdays: wd, startDate: b.startDate, endDate: b.endDate }, createdCount: dates.length }, 201)
})
