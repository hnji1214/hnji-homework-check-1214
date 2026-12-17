// API-010 아이 프로필 수정 (PIN은 API-011)
import { z } from 'zod'
import { api, ok } from '@/lib/server/http'
import { db } from '@/lib/server/db'
import { AppError } from '@/lib/shared/errors'
import { avatar, uuid } from '@/lib/shared/schemas'
import { logChange } from '@/lib/server/audit'

const schema = z.object({
  name: z.string().trim().min(1, '이름을 입력해 주세요.').max(10, '이름은 10자 이하로 입력해 주세요.').optional(),
  avatar: avatar.optional(),
})

export const PATCH = api<{ id: string }>('guardian', async (c) => {
  const id = uuid.safeParse(c.params.id)
  if (!id.success) throw new AppError('NOT_FOUND')
  const b = await c.parse(schema)
  const g = c.guardian!
  const q = db()
  const [cur] = await q`select * from children where id = ${id.data} and family_id = ${g.familyId}`
  if (!cur) throw new AppError('NOT_FOUND')
  const [ch] = await q`
    update children set name = ${b.name ?? cur.name}, avatar = ${b.avatar ?? cur.avatar}
    where id = ${cur.id} returning id, name, avatar`
  await logChange(q, { familyId: g.familyId, type: 'FAMILY', targetId: cur.id, summary: '아이 프로필을 수정함', before: { name: cur.name, avatar: cur.avatar }, after: { name: ch.name, avatar: ch.avatar }, actor: { type: 'GUARDIAN', id: g.id, name: g.displayName } })
  return ok({ child: { id: ch.id, name: ch.name, avatar: ch.avatar } })
})
