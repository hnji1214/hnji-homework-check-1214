// API-019 대기 중 초대 목록 / API-020 초대 링크 생성 (소유자)
import { z } from 'zod'
import { api, ok } from '@/lib/server/http'
import { db, transaction } from '@/lib/server/db'
import { randomCode } from '@/lib/server/auth'
import { AppError } from '@/lib/shared/errors'
import { kstIso } from '@/lib/server/time'
import { logChange } from '@/lib/server/audit'

const site = () => process.env.NEXT_PUBLIC_SITE_URL ?? ''

export const GET = api('owner', async (c) => {
  const rows = await db()`
    select id, code, invitee_label, expires_at, created_at from invites
    where family_id = ${c.familyId} and used_at is null and revoked_at is null and expires_at > now()
    order by created_at desc`
  return ok({ invites: rows.map((i) => ({ id: i.id, inviteeLabel: i.inviteeLabel, url: `${site()}/invite/${i.code}`, expiresAt: kstIso(i.expiresAt), createdAt: kstIso(i.createdAt) })) })
})

export const POST = api('owner', async (c) => {
  const b = await c.parse(z.object({ inviteeLabel: z.string().trim().min(1, '이름은 1~10자입니다.').max(10, '이름은 1~10자입니다.').optional() }))
  const g = c.guardian!
  const inv = await transaction(async (tx) => {
    await tx`select id from families where id = ${g.familyId} for update`
    const [n] = await tx`select count(*)::int as n from invites where family_id = ${g.familyId} and used_at is null and revoked_at is null and expires_at > now()`
    if (n.n >= 5) throw new AppError('LIMIT_EXCEEDED', { message: '대기 중인 초대는 5개까지 만들 수 있습니다.' })
    const [i] = await tx`
      insert into invites (family_id, code, invitee_label, created_by_guardian_id, expires_at)
      values (${g.familyId}, ${randomCode(32)}, ${b.inviteeLabel ?? null}, ${g.id}, now() + interval '7 days') returning *`
    await logChange(tx, { familyId: g.familyId, type: 'FAMILY', targetId: i.id, summary: `보호자 초대 링크를 만듦${b.inviteeLabel ? `(${b.inviteeLabel})` : ''}`, actor: { type: 'GUARDIAN', id: g.id, name: g.displayName } })
    return i
  })
  return ok({ invite: { id: inv.id, url: `${site()}/invite/${inv.code}`, expiresAt: kstIso(inv.expiresAt) } }, 201)
})
