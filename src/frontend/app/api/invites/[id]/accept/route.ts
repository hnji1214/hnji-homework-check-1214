// API-023 초대 수락 (SESSION / LOGIN / SIGNUP). 코드 사용 + 합류 + 세션 + 알림을 한 트랜잭션에서 처리
import { z } from 'zod'
import { api, ok } from '@/lib/server/http'
import { db, transaction, isUniqueViolation } from '@/lib/server/db'
import { hashSecret, verifySecret } from '@/lib/server/auth'
import { AppError } from '@/lib/shared/errors'
import { displayName, email, password } from '@/lib/shared/schemas'
import { guardianFromRequest } from '@/lib/server/session'
import { assertNotLimited, hit } from '@/lib/server/rate-limit'
import { issueParentSession } from '@/lib/server/session-issue'
import { notifyGuardians } from '@/lib/server/notify'
import { logChange } from '@/lib/server/audit'
import { inviteInvalid } from '@/lib/server/invite'

const schema = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('SESSION') }),
  z.object({ mode: z.literal('LOGIN'), email, password: z.string().min(1, '비밀번호를 입력해 주세요.') }),
  z.object({ mode: z.literal('SIGNUP'), email, password, displayName }),
])

export const POST = api<{ id: string }>('public', async (c) => {
  const b = await c.parse(schema)
  const code = c.params.id
  const q = db()
  const [inv] = await q`
    select id, family_id from invites where code = ${code} and used_at is null and revoked_at is null and expires_at > now()`
  if (!inv) throw await inviteInvalid(code)
  const [fam] = await q`select name from families where id = ${inv.familyId}`

  // 합류할 보호자 확정
  let guardian: { id: string; familyId: string | null; displayName: string; sessionVersion: number } | null = null
  let newPasswordHash: string | null = null
  if (b.mode === 'SESSION') {
    const me = await guardianFromRequest(c.req)
    if (!me) throw new AppError('UNAUTHORIZED')
    guardian = { id: me.id, familyId: me.familyId, displayName: me.displayName, sessionVersion: -1 }
  } else if (b.mode === 'LOGIN') {
    await assertNotLimited('LOGIN', b.email, 10)
    const [g] = await q`select id, family_id, password_hash, display_name, session_version from guardians where lower(email) = ${b.email}`
    if (!g || !(await verifySecret(b.password, g.passwordHash))) {
      await hit('LOGIN', b.email)
      throw new AppError('INVALID_CREDENTIALS')
    }
    guardian = { id: g.id, familyId: g.familyId, displayName: g.displayName, sessionVersion: g.sessionVersion }
  } else {
    await assertNotLimited('SIGNUP', c.ip, 10)
    await hit('SIGNUP', c.ip)
    const [dup] = await q`select 1 as x from guardians where lower(email) = ${b.email}`
    if (dup) throw new AppError('EMAIL_EXISTS')
    newPasswordHash = await hashSecret(b.password)
  }

  // 이미 같은 가족이면 초대를 소모하지 않고 200, 다른 가족이면 409
  if (guardian?.familyId) {
    if (guardian.familyId === inv.familyId) {
      if (guardian.sessionVersion >= 0) await issueParentSession(c, { id: guardian.id, familyId: guardian.familyId, sessionVersion: guardian.sessionVersion })
      return ok({ guardian: { id: guardian.id, displayName: guardian.displayName, isOwner: false }, family: { id: inv.familyId, name: fam.name }, next: '/parent' })
    }
    throw new AppError('ALREADY_IN_FAMILY')
  }

  let joined
  try {
    joined = await transaction(async (tx) => {
      const [claimed] = await tx`
        update invites set used_at = now() where id = ${inv.id} and used_at is null and revoked_at is null and expires_at > now() returning id`
      if (!claimed) throw new AppError('INVITE_INVALID', { data: { reason: 'USED' } }) // 동시에 다른 사람이 수락
      let g
      if (b.mode === 'SIGNUP') {
        ;[g] = await tx`
          insert into guardians (family_id, email, password_hash, display_name, is_owner, joined_at)
          values (${inv.familyId}, ${b.email}, ${newPasswordHash}, ${b.displayName}, false, now())
          returning id, display_name, session_version`
      } else {
        ;[g] = await tx`update guardians set family_id = ${inv.familyId}, joined_at = now() where id = ${guardian!.id} returning id, display_name, session_version`
      }
      await tx`update invites set used_by_guardian_id = ${g.id} where id = ${inv.id}`
      await notifyGuardians(tx, { familyId: inv.familyId, type: 'GUARDIAN_JOINED', text: `${g.displayName}님이 가족에 합류했어요.`, link: '/parent/family', dedupeKey: `GUARDIAN_JOINED:${g.id}:${inv.id}`, exceptGuardianId: g.id })
      await logChange(tx, { familyId: inv.familyId, type: 'FAMILY', targetId: g.id, summary: `${g.displayName} 보호자가 합류함`, actor: { type: 'GUARDIAN', id: g.id, name: g.displayName } })
      return g
    })
  } catch (e) {
    if (isUniqueViolation(e)) throw new AppError('EMAIL_EXISTS')
    throw e
  }
  await issueParentSession(c, { id: joined.id, familyId: inv.familyId, sessionVersion: joined.sessionVersion })
  return ok({ guardian: { id: joined.id, displayName: joined.displayName, isOwner: false }, family: { id: inv.familyId, name: fam.name }, next: '/parent' })
})
