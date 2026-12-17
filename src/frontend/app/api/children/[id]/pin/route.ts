// API-011 PIN 재설정 (잠금 해제 포함)
import { z } from 'zod'
import { api, ok } from '@/lib/server/http'
import { db } from '@/lib/server/db'
import { hashSecret, isWeakPin } from '@/lib/server/auth'
import { AppError } from '@/lib/shared/errors'
import { pin, uuid } from '@/lib/shared/schemas'
import { logChange } from '@/lib/server/audit'

export const PUT = api<{ id: string }>('guardian', async (c) => {
  const id = uuid.safeParse(c.params.id)
  if (!id.success) throw new AppError('NOT_FOUND')
  const b = await c.parse(z.object({ pin }))
  const g = c.guardian!
  const q = db()
  const hash = await hashSecret(b.pin)
  const [ch] = await q`
    update children set pin_hash = ${hash}, pin_failed_count = 0, pin_locked_until = null
    where id = ${id.data} and family_id = ${g.familyId} returning id, name`
  if (!ch) throw new AppError('NOT_FOUND')
  await logChange(q, { familyId: g.familyId, type: 'FAMILY', targetId: ch.id, summary: `${ch.name}의 PIN을 다시 정함`, actor: { type: 'GUARDIAN', id: g.id, name: g.displayName } })
  return ok({ weakPin: isWeakPin(b.pin), unlocked: true })
})
