// API-050 판정 결과 목록
import { api, ok } from '@/lib/server/http'
import { db } from '@/lib/server/db'
import { decodeCursor, encodeCursor, pageLimit, serializePeriod } from '@/lib/server/serialize'

export const GET = api('guardian', async (c) => {
  const q = db()
  const cur = decodeCursor(c.query.get('cursor'))
  const limit = pageLimit(c.query.get('limit'))
  const rows = await q`
    select bp.*, g.display_name as judged_by_name, bp.period_start::text as ts
    from bonus_periods bp left join guardians g on g.id = bp.judged_by_guardian_id
    where bp.family_id = ${c.familyId} and bp.result <> 'PENDING'
      ${cur ? q`and (bp.period_start, bp.id) < (${cur.ts}::date, ${cur.id}::uuid)` : q``}
    order by bp.period_start desc, bp.id desc limit ${limit + 1}`
  const page = rows.slice(0, limit)
  return ok({ items: page.map(serializePeriod), nextCursor: rows.length > limit ? encodeCursor(page[page.length - 1].ts, page[page.length - 1].id) : null })
})
