// API-001 보호자 가입 + 가족 생성
import { z } from 'zod'
import { api, ok } from '@/lib/server/http'
import { db, transaction, isUniqueViolation } from '@/lib/server/db'
import { hashSecret } from '@/lib/server/auth'
import { assertNotLimited, hit } from '@/lib/server/rate-limit'
import { AppError } from '@/lib/shared/errors'
import { displayName, email, password } from '@/lib/shared/schemas'
import { DEFAULT_SUBJECTS } from '@/lib/server/defaults'
import { mondayOf, todayKst } from '@/lib/server/time'
import { issueParentSession } from '@/lib/server/session-issue'
import { logChange } from '@/lib/server/audit'

const schema = z.object({
  email, password, displayName,
  familyName: z.string({ required_error: '가족 이름을 입력해 주세요.' }).trim().min(1, '가족 이름을 입력해 주세요.').max(20, '가족 이름은 20자 이하로 입력해 주세요.'),
})

export const POST = api('public', async (c) => {
  const b = await c.parse(schema)
  await assertNotLimited('SIGNUP', c.ip, 10)
  await hit('SIGNUP', c.ip)
  const [dup] = await db()`select 1 as x from guardians where lower(email) = ${b.email}`
  if (dup) throw new AppError('EMAIL_EXISTS')
  const passwordHash = await hashSecret(b.password)

  let created
  try {
    created = await transaction(async (tx) => {
      const [f] = await tx`insert into families (name) values (${b.familyName}) returning id, name`
      const [g] = await tx`
        insert into guardians (family_id, email, password_hash, display_name, is_owner, joined_at)
        values (${f.id}, ${b.email}, ${passwordHash}, ${b.displayName}, true, now())
        returning id, display_name, is_owner, session_version`
      let order = 1
      for (const s of DEFAULT_SUBJECTS) {
        await tx`insert into subjects (family_id, name, icon, color, sort_order) values (${f.id}, ${s.name}, ${s.icon}, ${s.color}, ${order++})`
      }
      // 보너스 규칙 기본값: 매주, 완수율 80%, 10포인트, 사용 안 함 (온보딩에서 켤지 묻는다)
      await tx`
        insert into bonus_rules (family_id, enabled, period_type, criteria_type, criteria_value, bonus_points, effective_from, created_by_guardian_id)
        values (${f.id}, false, 'WEEKLY', 'RATE', 80, 10, ${mondayOf(todayKst())}, ${g.id})`
      await logChange(tx, { familyId: f.id, type: 'FAMILY', targetId: f.id, summary: '가족을 만듦', actor: { type: 'GUARDIAN', id: g.id, name: g.displayName } })
      return { f, g }
    })
  } catch (e) {
    if (isUniqueViolation(e)) throw new AppError('EMAIL_EXISTS')
    throw e
  }
  await issueParentSession(c, { id: created.g.id, familyId: created.f.id, sessionVersion: created.g.sessionVersion })
  return ok({
    guardian: { id: created.g.id, displayName: created.g.displayName, isOwner: true },
    family: { id: created.f.id, name: created.f.name },
    next: '/onboarding',
  }, 201)
})
