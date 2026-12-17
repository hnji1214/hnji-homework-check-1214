// API-051 재판정
import { api, ok } from '@/lib/server/http'
import { db } from '@/lib/server/db'
import { rejudgePeriod } from '@/lib/server/bonus'
import { getSummary } from '@/lib/server/points'
import { serializePeriod } from '@/lib/server/serialize'

export const POST = api<{ id: string }>('guardian', async (c) => {
  const g = c.guardian!
  const r = await rejudgePeriod(g.familyId, c.params.id, { id: g.id, name: g.displayName })
  return ok({ period: serializePeriod(r.period), changed: r.changed, points: await getSummary(db(), r.childId) })
})
