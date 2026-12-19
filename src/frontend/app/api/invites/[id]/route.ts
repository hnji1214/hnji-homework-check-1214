// API-021 초대 폐기(소유자, id) / API-022 초대 링크 확인(공개, code) — 같은 경로 세그먼트를 공유
import { api, noContent, ok } from '@/lib/server/http'
import { db } from '@/lib/server/db'
import { AppError } from '@/lib/shared/errors'
import { assertNotLimited, hit } from '@/lib/server/rate-limit'
import { guardianFromRequest } from '@/lib/server/session'
import { kstIso } from '@/lib/server/time'
import { uuid } from '@/lib/shared/schemas'
import { logChange } from '@/lib/server/audit'
import { inviteInvalid } from '@/lib/server/invite'

export const GET = api<{ id: string }>('public', async (c) => {
  await assertNotLimited('INVITE_LOOKUP', c.ip, 30)
  await hit('INVITE_LOOKUP', c.ip)
  const [i] = await db()`
    select i.expires_at, i.invitee_label, f.name as family_name, g.display_name as inviter_name
    from invites i join families f on f.id = i.family_id left join guardians g on g.id = i.created_by_guardian_id
    where i.code = ${c.params.id} and i.used_at is null and i.revoked_at is null and i.expires_at > now()`
  if (!i) throw await inviteInvalid(c.params.id)
  const me = await guardianFromRequest(c.req)
  return ok({ familyName: i.familyName, inviterName: i.inviterName, inviteeLabel: i.inviteeLabel, expiresAt: kstIso(i.expiresAt), isLoggedIn: !!me })
})

export const DELETE = api<{ id: string }>('owner', async (c) => {
  const id = uuid.safeParse(c.params.id)
  if (!id.success) throw new AppError('NOT_FOUND')
  const g = c.guardian!
  const q = db()
  const [i] = await q`update invites set revoked_at = now() where id = ${id.data} and family_id = ${g.familyId} and used_at is null and revoked_at is null returning id`
  if (!i) throw new AppError('NOT_FOUND')
  await logChange(q, { familyId: g.familyId, type: 'FAMILY', targetId: i.id, summary: '보호자 초대 링크를 폐기함', actor: { type: 'GUARDIAN', id: g.id, name: g.displayName } })
  return noContent()
})
