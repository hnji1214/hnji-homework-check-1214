// API-016 가족 정보 / API-018 가족 삭제 (소유자)
import { z } from 'zod'
import { api, ok } from '@/lib/server/http'
import { db, transaction } from '@/lib/server/db'
import { AppError } from '@/lib/shared/errors'
import { kstIso } from '@/lib/server/time'
import { maskEmail } from '@/lib/server/serialize'
import { COOKIE } from '@/lib/server/auth'

export const GET = api('guardian', async (c) => {
  const q = db()
  const g = c.guardian!
  const [f] = await q`select id, name, created_at from families where id = ${g.familyId}`
  const guardians = await q`select id, display_name, email, is_owner, joined_at from guardians where family_id = ${g.familyId} order by is_owner desc, joined_at`
  const [ch] = await q`select id, name, avatar, (pin_locked_until > now()) as locked from children where family_id = ${g.familyId} order by created_at limit 1`
  return ok({
    family: { id: f.id, name: f.name, createdAt: kstIso(f.createdAt) },
    guardians: guardians.map((x) => ({
      id: x.id, displayName: x.displayName, email: x.id === g.id ? x.email : maskEmail(x.email),
      isOwner: x.isOwner, joinedAt: kstIso(x.joinedAt),
    })),
    child: ch ? { id: ch.id, name: ch.name, avatar: ch.avatar, locked: ch.locked ?? false } : null,
    me: { id: g.id, isOwner: g.isOwner },
  })
})

/** 가족의 모든 데이터를 삭제. 소유자 계정만 남기고 소속을 해제, 나머지 보호자 계정은 삭제 (Q-1) */
export const DELETE = api('owner', async (c) => {
  const b = await c.parse(z.object({ confirmName: z.string({ required_error: '가족 이름을 입력해 주세요.' }) }))
  const g = c.guardian!
  if (b.confirmName !== g.familyName) throw new AppError('VALIDATION_ERROR', { fields: { confirmName: '가족 이름이 일치하지 않습니다.' } })
  await transaction(async (tx) => {
    await tx`select set_config('app.purge_family', 'on', true)` // 원장·이력 삭제 허용 (트랜잭션 한정)
    await tx`delete from guardians where family_id = ${g.familyId} and id <> ${g.id}`
    await tx`update guardians set family_id = null, is_owner = false, joined_at = null, session_version = session_version + 1 where id = ${g.id}`
    await tx`delete from families where id = ${g.familyId}`
  })
  c.clearCookie(COOKIE.parent)
  return ok({ next: '/login' })
})
