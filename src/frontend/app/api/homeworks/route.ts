// API-028 기간별 숙제 목록 / API-029 숙제 등록
import { z } from 'zod'
import { api, ok } from '@/lib/server/http'
import { db, transaction } from '@/lib/server/db'
import { AppError } from '@/lib/shared/errors'
import { amount30, dateStr, points15, title30, uuid } from '@/lib/shared/schemas'
import { dateRange, diffDays, isValidDate, todayKst } from '@/lib/server/time'
import { hwSelect, serializeHomework } from '@/lib/server/serialize'
import { checkedStart, getHomework, inJudgedPeriod } from '@/lib/server/homework'
import { primaryChild } from '@/lib/server/family-util'
import { logChange } from '@/lib/server/audit'

export const GET = api('guardian', async (c) => {
  const q = db()
  const from = c.query.get('from') ?? '', to = c.query.get('to') ?? ''
  const fields: Record<string, string> = {}
  if (!isValidDate(from)) fields.from = '시작 날짜 형식이 올바르지 않습니다.'
  if (!isValidDate(to)) fields.to = '끝 날짜 형식이 올바르지 않습니다.'
  if (!Object.keys(fields).length) {
    if (from > to) fields.to = '끝 날짜는 시작 날짜 이후여야 합니다.'
    else if (diffDays(to, from) > 41) fields.to = '조회 기간은 최대 42일입니다.'
  }
  const status = c.query.get('status')
  if (status && !['TODO', 'DONE', 'EXCLUDED'].includes(status)) fields.status = '상태 값이 올바르지 않습니다.'
  const subjectId = c.query.get('subjectId')
  if (subjectId && !uuid.safeParse(subjectId).success) fields.subjectId = '과목 ID 형식이 올바르지 않습니다.'
  if (Object.keys(fields).length) throw new AppError('VALIDATION_ERROR', { fields })

  const rows = await q`
    ${hwSelect(q)}
    where h.family_id = ${c.familyId} and h.deleted_at is null and h.due_date >= ${from} and coalesce(h.start_date, h.due_date) <= ${to}
      ${status ? q`and h.status = ${status}` : q``}
      ${subjectId ? q`and h.subject_id = ${subjectId}` : q``}
    order by h.due_date, h.sort_order, h.created_at`
  const cheers = await q`
    select ch.id, ch.message, ch.author_name, ch.author_guardian_id, ch.target_type, ch.homework_id,
           coalesce(ch.cheer_date, hw.due_date) as day
    from cheers ch left join homeworks hw on hw.id = ch.homework_id
    where ch.family_id = ${c.familyId} and coalesce(ch.cheer_date, hw.due_date) between ${from} and ${to}`
  const judged = await q`
    select id, period_start, period_end from bonus_periods
    where family_id = ${c.familyId} and result <> 'PENDING' and period_start <= ${to} and period_end >= ${from}
    order by period_start`

  const spanning = rows.filter((r) => r.dueDate > to) // 조회 범위 안에서 시작해 범위 뒤에 끝나는 기간 숙제
  const days = dateRange(from, to).map((date) => {
    const list = rows.filter((r) => r.dueDate === date)
    return {
      date,
      total: list.length,
      done: list.filter((r) => r.status === 'DONE').length,
      excluded: list.filter((r) => r.status === 'EXCLUDED').length,
      homeworks: list.map(serializeHomework),
      cheers: cheers.filter((x) => x.day === date).map((x) => ({ id: x.id, message: x.message, homeworkId: x.homeworkId ?? null, author: { id: x.authorGuardianId ?? null, name: x.authorName } })),
    }
  })
  return ok({ from, to, days, spanning: spanning.map(serializeHomework), judgedPeriods: judged.map((p) => ({ id: p.id, start: p.periodStart, end: p.periodEnd })) })
})

const createSchema = z.object({
  subjectId: uuid, title: title30, amount: amount30, startDate: dateStr.nullish(), dueDate: dateStr, points: points15.optional(),
})

export const POST = api('guardian', async (c) => {
  const b = await c.parse(createSchema)
  const g = c.guardian!
  const today = todayKst()
  if (Math.abs(diffDays(b.dueDate, today)) > 366) throw new AppError('VALIDATION_ERROR', { fields: { dueDate: '숙제할 날은 오늘 기준 1년 이내여야 합니다.' } })
  const start = checkedStart(b.startDate, b.dueDate)
  const result = await transaction(async (tx) => {
    const [s] = await tx`select id, hidden from subjects where id = ${b.subjectId} and family_id = ${g.familyId}`
    if (!s) throw new AppError('NOT_FOUND', { message: '과목을 찾을 수 없습니다.' })
    if (s.hidden) throw new AppError('VALIDATION_ERROR', { fields: { subjectId: '숨긴 과목에는 숙제를 등록할 수 없습니다.' } })
    const child = await primaryChild(tx, g.familyId)
    const [h] = await tx`
      insert into homeworks (family_id, child_id, subject_id, title, amount, start_date, due_date, points, created_by_guardian_id)
      values (${g.familyId}, ${child.id}, ${b.subjectId}, ${b.title}, ${b.amount || null}, ${start}, ${b.dueDate}, ${b.points ?? 1}, ${g.id})
      returning id`
    await logChange(tx, { familyId: g.familyId, type: 'HOMEWORK', targetId: h.id, summary: `${b.title}을(를) ${start ? `${start}~` : ''}${b.dueDate} 숙제로 등록함`, after: { startDate: start, dueDate: b.dueDate, points: b.points ?? 1 }, actor: { type: 'GUARDIAN', id: g.id, name: g.displayName } })
    return { hw: await getHomework(tx, g.familyId, h.id), judged: await inJudgedPeriod(tx, child.id, b.dueDate) }
  })
  return ok({ homework: serializeHomework(result.hw), inJudgedPeriod: result.judged }, 201)
})
