// API-064 지급 완료 (보호자)
import { z } from 'zod'
import { api, ok } from '@/lib/server/http'
import { transaction } from '@/lib/server/db'
import { deliver } from '@/lib/server/exchange'
import { serializeExchange } from '@/lib/server/serialize'
import { summarize } from '@/lib/server/points'

export const POST = api<{ id: string }>('guardian', async (c) => {
  await c.parse(z.object({}))
  const g = c.guardian!
  const base = { familyId: g.familyId, id: c.params.id, actor: { type: 'GUARDIAN' as const, id: g.id, name: g.displayName } }
  const r = await transaction((tx) => deliver(tx, base))
  return ok({ exchange: serializeExchange(r.exchange), points: summarize(r.account) })
})
