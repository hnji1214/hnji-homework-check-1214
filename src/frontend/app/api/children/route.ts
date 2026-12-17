// API-009 아이 프로필 생성 (가족당 1명, D-1)
import { z } from 'zod'
import { api, ok } from '@/lib/server/http'
import { transaction } from '@/lib/server/db'
import { hashSecret, isWeakPin } from '@/lib/server/auth'
import { AppError } from '@/lib/shared/errors'
import { avatar, pin } from '@/lib/shared/schemas'
import { logChange } from '@/lib/server/audit'

const schema = z.object({
  name: z.string({ required_error: '이름을 입력해 주세요.' }).trim().min(1, '이름을 입력해 주세요.').max(10, '이름은 10자 이하로 입력해 주세요.'),
  avatar, pin,
})

export const POST = api('guardian', async (c) => {
  const b = await c.parse(schema)
  const g = c.guardian!
  const hash = await hashSecret(b.pin)
  const child = await transaction(async (tx) => {
    await tx`select id from families where id = ${g.familyId} for update` // 동시 생성 방지
    const [n] = await tx`select count(*)::int as n from children where family_id = ${g.familyId}`
    if (n.n >= 1) throw new AppError('CHILD_LIMIT')
    const [ch] = await tx`insert into children (family_id, name, avatar, pin_hash) values (${g.familyId}, ${b.name}, ${b.avatar}, ${hash}) returning id, name, avatar`
    await tx`insert into point_accounts (child_id, family_id) values (${ch.id}, ${g.familyId})`
    await logChange(tx, { familyId: g.familyId, type: 'FAMILY', targetId: ch.id, summary: `아이 프로필(${ch.name})을 만듦`, actor: { type: 'GUARDIAN', id: g.id, name: g.displayName } })
    return ch
  })
  return ok({ child: { id: child.id, name: child.name, avatar: child.avatar }, weakPin: isWeakPin(b.pin) }, 201)
})
