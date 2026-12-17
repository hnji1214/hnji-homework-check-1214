// API-005 비밀번호 재설정 메일 요청 (P1). 가입 여부와 관계없이 같은 응답
import { z } from 'zod'
import { api, ok } from '@/lib/server/http'
import { db } from '@/lib/server/db'
import { randomCode, sha256 } from '@/lib/server/auth'
import { assertNotLimited, hit } from '@/lib/server/rate-limit'
import { email } from '@/lib/shared/schemas'

export const POST = api('public', async (c) => {
  const b = await c.parse(z.object({ email }))
  await assertNotLimited('PASSWORD_RESET', c.ip, 5)
  await hit('PASSWORD_RESET', c.ip)
  const q = db()
  const [g] = await q`select id from guardians where lower(email) = ${b.email}`
  if (g) {
    const token = randomCode(32)
    await q`delete from password_reset_tokens where guardian_id = ${g.id}`
    await q`insert into password_reset_tokens (guardian_id, token_hash, expires_at) values (${g.id}, ${sha256(token)}, now() + interval '1 hour')`
    const link = `${process.env.NEXT_PUBLIC_SITE_URL ?? ''}/reset-password?token=${token}`
    // 메일 발송 수단은 미확정(시스템정의서 O-1). 연결 전까지 개발 환경에서만 서버 로그에 링크를 남긴다
    if (process.env.NODE_ENV !== 'production') console.log('[password-reset] dev link:', link)
  }
  return ok({ sent: true })
})
