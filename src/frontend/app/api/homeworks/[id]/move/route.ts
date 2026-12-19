// API-074 못 한 숙제 다른 날로 옮기기
import { z } from 'zod'
import { api, ok } from '@/lib/server/http'
import { transaction } from '@/lib/server/db'
import { dateStr } from '@/lib/shared/schemas'
import { serializeHomework } from '@/lib/server/serialize'
import { getHomework, moveHomework } from '@/lib/server/homework'

const schema = z.object({ toDate: dateStr })

export const POST = api<{ id: string }>('guardian', async (c) => {
  const b = await c.parse(schema)
  const g = c.guardian!
  const fresh = await transaction(async (tx) => {
    const hw = await getHomework(tx, g.familyId, c.params.id, true)
    await moveHomework(tx, g.familyId, hw, b.toDate, { type: 'GUARDIAN', id: g.id, name: g.displayName })
    return getHomework(tx, g.familyId, hw.id)
  })
  return ok({ homework: serializeHomework(fresh) })
})
