// API-027 과목 수정·숨기기·순서 (삭제 API 없음)
import { z } from 'zod'
import { api, ok } from '@/lib/server/http'
import { db, isUniqueViolation } from '@/lib/server/db'
import { AppError } from '@/lib/shared/errors'
import { subjectColor, uuid } from '@/lib/shared/schemas'
import { logChange } from '@/lib/server/audit'

const schema = z.object({
  name: z.string().trim().min(1, '과목 이름을 입력해 주세요.').max(10, '과목 이름은 10자 이하로 입력해 주세요.').optional(),
  icon: z.string().min(1).max(30).optional(),
  color: subjectColor.optional(),
  hidden: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(1000).optional(),
})

export const PATCH = api<{ id: string }>('guardian', async (c) => {
  const id = uuid.safeParse(c.params.id)
  if (!id.success) throw new AppError('NOT_FOUND')
  const b = await c.parse(schema)
  const g = c.guardian!
  const q = db()
  const [cur] = await q`select * from subjects where id = ${id.data} and family_id = ${g.familyId}`
  if (!cur) throw new AppError('NOT_FOUND')
  try {
    const [s] = await q`
      update subjects set name = ${b.name ?? cur.name}, icon = ${b.icon ?? cur.icon}, color = ${b.color ?? cur.color},
        hidden = ${b.hidden ?? cur.hidden}, sort_order = ${b.sortOrder ?? cur.sortOrder}
      where id = ${cur.id} returning id, name, icon, color, hidden, sort_order`
    await logChange(q, { familyId: g.familyId, type: 'HOMEWORK', targetId: cur.id, summary: `과목 '${cur.name}'을(를) 수정함`, before: { name: cur.name, hidden: cur.hidden }, after: { name: s.name, hidden: s.hidden }, actor: { type: 'GUARDIAN', id: g.id, name: g.displayName } })
    const [n] = await q`select count(*)::int as n from homeworks where subject_id = ${cur.id} and deleted_at is null`
    return ok({ subject: { ...s, homeworkCount: n.n } })
  } catch (e) {
    if (isUniqueViolation(e)) throw new AppError('CONFLICT', { message: '같은 이름의 과목이 있습니다.', fields: { name: '같은 이름의 과목이 있습니다.' } })
    throw e
  }
})
