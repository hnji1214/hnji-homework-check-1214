// API-025 과목 목록 / API-026 과목 추가 (최대 20개)
import { z } from 'zod'
import { api, ok } from '@/lib/server/http'
import { db, transaction, isUniqueViolation } from '@/lib/server/db'
import { AppError } from '@/lib/shared/errors'
import { subjectColor } from '@/lib/shared/schemas'
import { logChange } from '@/lib/server/audit'

const name = z.string({ required_error: '과목 이름을 입력해 주세요.' }).trim().min(1, '과목 이름을 입력해 주세요.').max(10, '과목 이름은 10자 이하로 입력해 주세요.')

export const GET = api('guardian', async (c) => {
  const includeHidden = c.query.get('includeHidden') === 'true'
  const rows = await db()`
    select s.id, s.name, s.icon, s.color, s.hidden, s.sort_order,
           (select count(*)::int from homeworks h where h.subject_id = s.id and h.deleted_at is null) as homework_count
    from subjects s where s.family_id = ${c.familyId} ${includeHidden ? db()`` : db()`and s.hidden = false`}
    order by s.sort_order, s.created_at`
  return ok({ subjects: rows })
})

export const POST = api('guardian', async (c) => {
  const b = await c.parse(z.object({ name, icon: z.string({ required_error: '아이콘을 선택해 주세요.' }).min(1).max(30), color: subjectColor }))
  const g = c.guardian!
  try {
    const s = await transaction(async (tx) => {
      await tx`select id from families where id = ${g.familyId} for update`
      const [n] = await tx`select count(*)::int as n, coalesce(max(sort_order), 0)::int as mx from subjects where family_id = ${g.familyId}`
      if (n.n >= 20) throw new AppError('LIMIT_EXCEEDED', { message: '과목은 20개까지 만들 수 있습니다.' })
      const [row] = await tx`
        insert into subjects (family_id, name, icon, color, sort_order) values (${g.familyId}, ${b.name}, ${b.icon}, ${b.color}, ${n.mx + 1})
        returning id, name, icon, color, hidden, sort_order`
      await logChange(tx, { familyId: g.familyId, type: 'HOMEWORK', targetId: row.id, summary: `과목 '${row.name}'을(를) 추가함`, actor: { type: 'GUARDIAN', id: g.id, name: g.displayName } })
      return row
    })
    return ok({ subject: { ...s, homeworkCount: 0 } }, 201)
  } catch (e) {
    if (isUniqueViolation(e)) throw new AppError('CONFLICT', { message: '같은 이름의 과목이 있습니다.', fields: { name: '같은 이름의 과목이 있습니다.' } })
    throw e
  }
})
