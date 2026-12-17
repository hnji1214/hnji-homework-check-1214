// API-006 새 비밀번호 저장 (P1). 모든 세션 무효화
import { z } from 'zod'
import { api, ok } from '@/lib/server/http'
import { transaction } from '@/lib/server/db'
import { hashSecret, sha256 } from '@/lib/server/auth'
import { AppError } from '@/lib/shared/errors'
import { password } from '@/lib/shared/schemas'

export const POST = api('public', async (c) => {
  const b = await c.parse(z.object({ token: z.string().min(10, '토큰이 올바르지 않습니다.'), newPassword: password }))
  const hash = await hashSecret(b.newPassword)
  await transaction(async (tx) => {
    const [t] = await tx`
      update password_reset_tokens set used_at = now()
      where token_hash = ${sha256(b.token)} and used_at is null and expires_at > now() returning guardian_id`
    if (!t) throw new AppError('BAD_REQUEST', { message: '만료되었거나 이미 사용한 링크입니다.' })
    await tx`update guardians set password_hash = ${hash}, session_version = session_version + 1 where id = ${t.guardianId}`
  })
  return ok({ next: '/login' })
})
