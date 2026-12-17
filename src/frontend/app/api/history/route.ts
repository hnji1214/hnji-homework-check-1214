// API-024 변경 이력 (커서 페이지네이션)
import { api, ok } from '@/lib/server/http'
import { db } from '@/lib/server/db'
import { AppError } from '@/lib/shared/errors'
import { decodeCursor, encodeCursor, pageLimit } from '@/lib/server/serialize'
import { isValidDate, kstIso } from '@/lib/server/time'

const TYPES = ['HOMEWORK', 'CHECK', 'POINT', 'REWARD', 'EXCHANGE', 'BONUS', 'FAMILY']

export const GET = api('guardian', async (c) => {
  const q = db()
  const types = (c.query.get('type') ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  if (types.some((t) => !TYPES.includes(t))) throw new AppError('VALIDATION_ERROR', { fields: { type: '이력 종류가 올바르지 않습니다.' } })
  const targetId = c.query.get('targetId')
  if (targetId && !/^[0-9a-f-]{36}$/i.test(targetId)) throw new AppError('VALIDATION_ERROR', { fields: { targetId: 'ID 형식이 올바르지 않습니다.' } })
  const from = c.query.get('from'), to = c.query.get('to')
  if ((from && !isValidDate(from)) || (to && !isValidDate(to))) throw new AppError('VALIDATION_ERROR', { fields: { from: '날짜 형식이 올바르지 않습니다.' } })
  const cur = decodeCursor(c.query.get('cursor'))
  const limit = pageLimit(c.query.get('limit'))

  const rows = await q`
    select cl.*, cl.created_at::text as ts,
           (cl.actor_guardian_id is not null and g.family_id is distinct from cl.family_id) as left_flag
    from change_logs cl left join guardians g on g.id = cl.actor_guardian_id
    where cl.family_id = ${c.familyId}
      ${types.length ? q`and cl.type = any(${types}::text[])` : q``}
      ${targetId ? q`and cl.target_id = ${targetId}` : q``}
      ${from ? q`and (cl.created_at at time zone 'Asia/Seoul')::date >= ${from}` : q``}
      ${to ? q`and (cl.created_at at time zone 'Asia/Seoul')::date <= ${to}` : q``}
      ${cur ? q`and (cl.created_at, cl.id) < (${cur.ts}::timestamptz, ${cur.id}::uuid)` : q``}
    order by cl.created_at desc, cl.id desc limit ${limit + 1}`
  const page = rows.slice(0, limit)
  return ok({
    items: page.map((r) => ({
      id: r.id, type: r.type, targetId: r.targetId, summary: r.summary, before: r.beforeData, after: r.afterData,
      actor: { type: r.actorType, id: r.actorGuardianId ?? r.actorChildId, name: r.actorName, left: r.leftFlag ?? false },
      createdAt: kstIso(r.createdAt),
    })),
    nextCursor: rows.length > limit ? encodeCursor(page[page.length - 1].ts, page[page.length - 1].id) : null,
  })
})
