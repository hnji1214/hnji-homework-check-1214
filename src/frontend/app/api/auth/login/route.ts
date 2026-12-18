// API-002 보호자 로그인
import { z } from 'zod'
import { api, ok } from '@/lib/server/http'
import { db } from '@/lib/server/db'
import { hashSecret, verifySecret } from '@/lib/server/auth'
import { assertNotLimited, hit } from '@/lib/server/rate-limit'
import { AppError } from '@/lib/shared/errors'
import { email } from '@/lib/shared/schemas'
import { deviceFromRequest } from '@/lib/server/session'
import { COOKIE } from '@/lib/server/auth'
import { issueParentSession } from '@/lib/server/session-issue'

const schema = z.object({ email, password: z.string({ required_error: '비밀번호를 입력해 주세요.' }).min(1, '비밀번호를 입력해 주세요.') })
let dummyHash: Promise<string> | null = null // 계정 존재 여부가 응답 시간으로 드러나지 않도록 더미 비교

export const POST = api('public', async (c) => {
  const b = await c.parse(schema)
  await assertNotLimited('LOGIN', b.email, 10)
  const [g] = await db()`
    select g.id, g.family_id, g.password_hash, g.display_name, g.is_owner, g.session_version, f.name as family_name,
           exists (select 1 from children ch where ch.family_id = g.family_id) as has_child
    from guardians g left join families f on f.id = g.family_id where lower(g.email) = ${b.email}`
  dummyHash ??= hashSecret('dummy-password-for-timing')
  const valid = await verifySecret(b.password, g?.passwordHash ?? (await dummyHash))
  if (!g || !valid) {
    await hit('LOGIN', b.email) // 실패만 카운트
    throw new AppError('INVALID_CREDENTIALS')
  }
  if (!g.familyId) {
    return ok({ guardian: { id: g.id, displayName: g.displayName, isOwner: false }, family: null, next: '/login?reason=no-family' })
  }
  // 이 브라우저에 다른 가족의 아이 기기 연결이 남아 있으면 해제 (아이 화면에 남의 가족 아이가 나오는 것을 막는다)
  const dev = await deviceFromRequest(c.req)
  if (dev && dev.familyId !== g.familyId) {
    c.clearCookie(COOKIE.device)
    c.clearCookie(COOKIE.kid)
  }
  await issueParentSession(c, { id: g.id, familyId: g.familyId, sessionVersion: g.sessionVersion })
  return ok({
    guardian: { id: g.id, displayName: g.displayName, isOwner: g.isOwner },
    family: { id: g.familyId, name: g.familyName },
    next: g.hasChild ? '/parent' : '/onboarding',
  })
})
