// API-017 보호자 내보내기 (소유자)
import { api, noContent } from '@/lib/server/http'
import { transaction } from '@/lib/server/db'
import { AppError } from '@/lib/shared/errors'
import { uuid } from '@/lib/shared/schemas'
import { logChange } from '@/lib/server/audit'

export const DELETE = api<{ id: string }>('owner', async (c) => {
  const id = uuid.safeParse(c.params.id)
  if (!id.success) throw new AppError('NOT_FOUND')
  const g = c.guardian!
  if (id.data === g.id) throw new AppError('INVALID_STATE', { message: '자기 자신은 내보낼 수 없습니다.' })
  await transaction(async (tx) => {
    const [t] = await tx`select id, display_name, is_owner from guardians where id = ${id.data} and family_id = ${g.familyId} for update`
    if (!t) throw new AppError('NOT_FOUND')
    if (t.isOwner) throw new AppError('INVALID_STATE', { message: '소유자는 내보낼 수 없습니다.' })
    // 소속 해제 + 세션 버전 +1 (기존 세션 무효화). 이력·칭찬의 작성자 이름은 스냅샷으로 보존
    await tx`update guardians set family_id = null, joined_at = null, session_version = session_version + 1 where id = ${t.id}`
    await logChange(tx, { familyId: g.familyId, type: 'FAMILY', targetId: t.id, summary: `${t.displayName} 보호자를 내보냄`, actor: { type: 'GUARDIAN', id: g.id, name: g.displayName } })
  })
  return noContent()
})
