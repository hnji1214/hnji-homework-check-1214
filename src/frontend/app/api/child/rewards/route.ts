// API-058 상점 구경 (아이): 필요 포인트 낮은 순, 품절은 맨 뒤
import { api, ok } from '@/lib/server/http'
import { db } from '@/lib/server/db'
import { getSummary } from '@/lib/server/points'
import { exSelect, serializeExchange } from '@/lib/server/serialize'

export const GET = api('kid', async (c) => {
  const q = db()
  const kid = c.kid!
  const stars = await getSummary(q, kid.childId, true)
  const rows = await q`
    select * from rewards where family_id = ${kid.familyId} and deleted_at is null order by sold_out, cost, sort_order`
  const pending = await q`${exSelect(q)} where e.child_id = ${kid.childId} and e.status = 'REQUESTED' order by e.requested_at desc`
  return ok({
    stars,
    rewards: rows.map((r) => ({
      id: r.id, name: r.name, cost: r.cost, emoji: r.emoji, description: r.description, soldOut: r.soldOut,
      canRequest: !r.soldOut && stars.available >= r.cost, starsNeeded: Math.max(r.cost - stars.available, 0),
    })),
    myPending: pending.map(serializeExchange),
  })
})
