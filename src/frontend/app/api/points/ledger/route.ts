// API-045 포인트 원장 내역 (보호자, 커서 페이지네이션)
import { api, ok } from '@/lib/server/http'
import { db } from '@/lib/server/db'
import { AppError } from '@/lib/shared/errors'
import { decodeCursor, encodeCursor, pageLimit, serializeLedger } from '@/lib/server/serialize'
import { isValidDate } from '@/lib/server/time'

const TYPES = ['HW_EARN', 'HW_REVOKE', 'BONUS', 'BONUS_REVOKE', 'EXCHANGE', 'EXCHANGE_REFUND', 'ADJUST_PLUS', 'ADJUST_MINUS']

export const GET = api('guardian', async (c) => {
  const q = db()
  const from = c.query.get('from'), to = c.query.get('to')
  if ((from && !isValidDate(from)) || (to && !isValidDate(to))) throw new AppError('VALIDATION_ERROR', { fields: { from: '날짜 형식이 올바르지 않습니다.' } })
  const types = (c.query.get('type') ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  if (types.some((t) => !TYPES.includes(t))) throw new AppError('VALIDATION_ERROR', { fields: { type: '유형이 올바르지 않습니다.' } })
  const cur = decodeCursor(c.query.get('cursor'))
  const limit = pageLimit(c.query.get('limit'))
  const rows = await q`
    select l.*, l.created_at::text as ts,
           (l.homework_id is not null and exists (select 1 from homeworks h where h.id = l.homework_id and h.deleted_at is not null)) as ref_deleted
    from point_ledger l where l.family_id = ${c.familyId}
      ${types.length ? q`and l.type = any(${types}::text[])` : q``}
      ${from ? q`and (l.created_at at time zone 'Asia/Seoul')::date >= ${from}` : q``}
      ${to ? q`and (l.created_at at time zone 'Asia/Seoul')::date <= ${to}` : q``}
      ${cur ? q`and (l.created_at, l.id) < (${cur.ts}::timestamptz, ${cur.id}::uuid)` : q``}
    order by l.created_at desc, l.id desc limit ${limit + 1}`
  const page = rows.slice(0, limit)
  return ok({ items: page.map(serializeLedger), nextCursor: rows.length > limit ? encodeCursor(page[page.length - 1].ts, page[page.length - 1].id) : null })
})
