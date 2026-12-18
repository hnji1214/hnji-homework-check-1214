// API-072 알림 목록 (세션 역할에 맞는 수신분, 90일 이내)
import { api, ok } from '@/lib/server/http'
import { db } from '@/lib/server/db'
import { decodeCursor, encodeCursor, pageLimit } from '@/lib/server/serialize'
import { kstIso } from '@/lib/server/time'

export const GET = api('any', async (c) => {
  const q = db()
  const cur = decodeCursor(c.query.get('cursor'))
  const limit = pageLimit(c.query.get('limit'))
  const mine = c.kid ? q`child_id = ${c.kid.childId} and type <> 'CHEER'` : q`guardian_id = ${c.guardian!.id}`
  const rows = await q`
    select *, created_at::text as ts from notifications
    where ${mine} and created_at > now() - interval '90 days'
      ${cur ? q`and (created_at, id) < (${cur.ts}::timestamptz, ${cur.id}::uuid)` : q``}
    order by created_at desc, id desc limit ${limit + 1}`
  const [u] = await q`select count(*)::int as n from notifications where ${mine} and read_at is null and created_at > now() - interval '90 days'`
  const page = rows.slice(0, limit)
  return ok({
    items: page.map((n) => ({ id: n.id, type: n.type, text: n.text, link: n.link, read: !!n.readAt, createdAt: kstIso(n.createdAt) })),
    unread: u.n,
    nextCursor: rows.length > limit ? encodeCursor(page[page.length - 1].ts, page[page.length - 1].id) : null,
  })
})
