// API-014 기기 연결 해제 (해당 기기의 아이 세션도 즉시 무효)
import { api, noContent } from '@/lib/server/http'
import { db } from '@/lib/server/db'
import { AppError } from '@/lib/shared/errors'
import { uuid } from '@/lib/shared/schemas'
import { logChange } from '@/lib/server/audit'

export const DELETE = api<{ id: string }>('guardian', async (c) => {
  const id = uuid.safeParse(c.params.id)
  if (!id.success) throw new AppError('NOT_FOUND')
  const g = c.guardian!
  const q = db()
  const [d] = await q`
    update child_devices set revoked_at = now() where id = ${id.data} and family_id = ${g.familyId} and revoked_at is null returning label`
  if (!d) throw new AppError('NOT_FOUND')
  await logChange(q, { familyId: g.familyId, type: 'FAMILY', targetId: id.data, summary: `아이 기기(${d.label}) 연결을 해제함`, actor: { type: 'GUARDIAN', id: g.id, name: g.displayName } })
  return noContent()
})
