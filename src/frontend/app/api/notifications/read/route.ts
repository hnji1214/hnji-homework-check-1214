// API-073 읽음 처리 (보호자별 독립)
import { z } from 'zod'
import { api, ok } from '@/lib/server/http'
import { db } from '@/lib/server/db'
import { AppError } from '@/lib/shared/errors'
import { uuid } from '@/lib/shared/schemas'

const schema = z.object({ ids: z.array(uuid).max(200).optional(), all: z.boolean().optional() })

export const POST = api('any', async (c) => {
  const b = await c.parse(schema)
  if (!b.all && (!b.ids || b.ids.length === 0)) throw new AppError('VALIDATION_ERROR', { fields: { ids: '읽음 처리할 알림을 선택해 주세요.' } })
  const q = db()
  const mine = c.kid ? q`child_id = ${c.kid.childId}` : q`guardian_id = ${c.guardian!.id}`
  if (b.all) await q`update notifications set read_at = now() where ${mine} and read_at is null`
  else await q`update notifications set read_at = now() where ${mine} and read_at is null and id = any(${b.ids!}::uuid[])`
  const [u] = await q`select count(*)::int as n from notifications where ${mine} and read_at is null`
  return ok({ unread: u.n })
})
