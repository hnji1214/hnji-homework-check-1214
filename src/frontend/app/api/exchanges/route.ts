// API-061 교환 목록 (보호자)
import { api, ok } from '@/lib/server/http'
import { db } from '@/lib/server/db'
import { AppError } from '@/lib/shared/errors'
import { decodeCursor, encodeCursor, pageLimit, serializeExchange } from '@/lib/server/serialize'

const STATUSES = ['REQUESTED', 'APPROVED', 'DELIVERED', 'REJECTED', 'CANCELED_BY_CHILD', 'CANCELED_REFUNDED']

export const GET = api('guardian', async (c) => {
  const q = db()
  const statuses = (c.query.get('status') ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  if (statuses.some((s) => !STATUSES.includes(s))) throw new AppError('VALIDATION_ERROR', { fields: { status: '상태 값이 올바르지 않습니다.' } })
  const cur = decodeCursor(c.query.get('cursor'))
  const limit = pageLimit(c.query.get('limit'))
  const list = await q`
    select e.*, g.display_name as processed_by_name, e.requested_at::text as ts
    from exchanges e left join guardians g on g.id = e.processed_by_guardian_id
    where e.family_id = ${c.familyId}
      ${statuses.length ? q`and e.status = any(${statuses}::text[])` : q``}
      ${cur ? q`and (e.requested_at, e.id) < (${cur.ts}::timestamptz, ${cur.id}::uuid)` : q``}
    order by e.requested_at desc, e.id desc limit ${limit + 1}`
  const counts = await q`select status, count(*)::int as n from exchanges where family_id = ${c.familyId} group by status`
  const page = list.slice(0, limit)
  return ok({
    items: page.map(serializeExchange),
    counts: Object.fromEntries(counts.map((r) => [r.status, r.n])),
    nextCursor: list.length > limit ? encodeCursor(page[page.length - 1].ts, page[page.length - 1].id) : null,
  })
})
