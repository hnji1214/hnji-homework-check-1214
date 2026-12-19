// API-035 주 계획 복사 (dryRun 미리보기 포함)
import { z } from 'zod'
import { api, ok } from '@/lib/server/http'
import { transaction } from '@/lib/server/db'
import { AppError } from '@/lib/shared/errors'
import { dateStr, uuid } from '@/lib/shared/schemas'
import { addDays, diffDays, isoWeekday } from '@/lib/server/time'
import { logChange } from '@/lib/server/audit'
import { primaryChild } from '@/lib/server/family-util'

const schema = z.object({
  sourceWeekStart: dateStr, targetWeekStart: dateStr, dryRun: z.boolean(), homeworkIds: z.array(uuid).max(200).optional(),
})

export const POST = api('guardian', async (c) => {
  const b = await c.parse(schema)
  const g = c.guardian!
  if (isoWeekday(b.sourceWeekStart) !== 1) throw new AppError('VALIDATION_ERROR', { fields: { sourceWeekStart: '월요일 날짜여야 합니다.' } })
  if (isoWeekday(b.targetWeekStart) !== 1) throw new AppError('VALIDATION_ERROR', { fields: { targetWeekStart: '월요일 날짜여야 합니다.' } })
  if (b.sourceWeekStart === b.targetWeekStart) throw new AppError('VALIDATION_ERROR', { fields: { targetWeekStart: '같은 주로는 복사할 수 없습니다.' } })
  if (!b.dryRun && (!b.homeworkIds || b.homeworkIds.length === 0)) throw new AppError('VALIDATION_ERROR', { fields: { homeworkIds: '복사할 숙제를 선택해 주세요.' } })
  const shift = diffDays(b.targetWeekStart, b.sourceWeekStart)

  return transaction(async (tx) => {
    const src = await tx`
      select h.*, s.name as subject_name from homeworks h join subjects s on s.id = h.subject_id
      where h.family_id = ${g.familyId} and h.deleted_at is null and h.due_date between ${b.sourceWeekStart} and ${addDays(b.sourceWeekStart, 6)}
      order by h.due_date, h.sort_order`
    if (src.length === 0) throw new AppError('CONFLICT', { message: '복사할 원본 주에 숙제가 없습니다.', data: { sourceEmpty: true } })
    const [t] = await tx`
      select count(*)::int as n from homeworks where family_id = ${g.familyId} and deleted_at is null
        and due_date between ${b.targetWeekStart} and ${addDays(b.targetWeekStart, 6)}`
    if (b.dryRun) {
      return ok({
        preview: src.map((h) => ({ sourceId: h.id, title: h.title, subjectName: h.subjectName, targetDate: addDays(h.dueDate, shift), defaultSelected: h.status !== 'EXCLUDED' })),
        targetHasHomeworks: t.n > 0, createdCount: 0,
      })
    }
    const pick = new Set(b.homeworkIds)
    const child = await primaryChild(tx, g.familyId)
    let created = 0
    for (const h of src.filter((x) => pick.has(x.id))) {
      await tx`
        insert into homeworks (family_id, child_id, subject_id, title, amount, start_date, due_date, points, created_by_guardian_id)
        values (${g.familyId}, ${child.id}, ${h.subjectId}, ${h.title}, ${h.amount}, ${h.startDate ? addDays(h.startDate, shift) : null}, ${addDays(h.dueDate, shift)}, ${h.points}, ${g.id})`
      created++
    }
    await logChange(tx, { familyId: g.familyId, type: 'HOMEWORK', summary: `지난 주 계획에서 숙제 ${created}개를 복사함`, after: { from: b.sourceWeekStart, to: b.targetWeekStart }, actor: { type: 'GUARDIAN', id: g.id, name: g.displayName } })
    return ok({ preview: [], targetHasHomeworks: t.n > 0, createdCount: created })
  })
})
