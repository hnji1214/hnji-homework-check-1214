// API-056 상품 수정·품절·순서 / API-057 상품 삭제(논리 삭제)
import { z } from 'zod'
import { api, ok, noContent } from '@/lib/server/http'
import { transaction } from '@/lib/server/db'
import { AppError } from '@/lib/shared/errors'
import { uuid } from '@/lib/shared/schemas'
import { serializeReward } from '@/lib/server/serialize'
import { logChange } from '@/lib/server/audit'

const schema = z.object({
  name: z.string().trim().min(1, '상품 이름을 입력해 주세요.').max(20, '상품 이름은 20자 이하로 입력해 주세요.').optional(),
  cost: z.number().int('필요 포인트는 정수입니다.').min(1, '필요 포인트는 1~1000입니다.').max(1000, '필요 포인트는 1~1000입니다.').optional(),
  emoji: z.string().trim().min(1).max(30).optional(),
  description: z.string().trim().max(50, '설명은 50자 이하로 입력해 주세요.').nullish(),
  soldOut: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(1000).optional(),
})

export const PATCH = api<{ id: string }>('guardian', async (c) => {
  const id = uuid.safeParse(c.params.id)
  if (!id.success) throw new AppError('NOT_FOUND')
  const b = await c.parse(schema)
  const g = c.guardian!
  return transaction(async (tx) => {
    const [cur] = await tx`select * from rewards where id = ${id.data} and family_id = ${g.familyId} and deleted_at is null for update`
    if (!cur) throw new AppError('NOT_FOUND')
    const [r] = await tx`
      update rewards set name = ${b.name ?? cur.name}, cost = ${b.cost ?? cur.cost}, emoji = ${b.emoji ?? cur.emoji},
        description = ${b.description === undefined ? cur.description : b.description || null},
        sold_out = ${b.soldOut ?? cur.soldOut}, sort_order = ${b.sortOrder ?? cur.sortOrder}
      where id = ${cur.id} returning *`
    const [p] = await tx`select count(*)::int as n from exchanges where reward_id = ${cur.id} and status = 'REQUESTED'`
    await logChange(tx, { familyId: g.familyId, type: 'REWARD', targetId: cur.id, summary: `상품 '${cur.name}'을(를) 수정함`, before: { name: cur.name, cost: cur.cost, soldOut: cur.soldOut }, after: { name: r.name, cost: r.cost, soldOut: r.soldOut }, actor: { type: 'GUARDIAN', id: g.id, name: g.displayName } })
    return ok({ reward: serializeReward({ ...r, pendingCount: p.n }) })
  })
})

export const DELETE = api<{ id: string }>('guardian', async (c) => {
  const id = uuid.safeParse(c.params.id)
  if (!id.success) throw new AppError('NOT_FOUND')
  const g = c.guardian!
  await transaction(async (tx) => {
    const [cur] = await tx`select * from rewards where id = ${id.data} and family_id = ${g.familyId} and deleted_at is null for update`
    if (!cur) throw new AppError('NOT_FOUND')
    const [p] = await tx`select count(*)::int as n from exchanges where reward_id = ${cur.id} and status = 'REQUESTED'`
    if (p.n > 0) throw new AppError('HAS_PENDING_EXCHANGE', { data: { pendingCount: p.n } })
    await tx`update rewards set deleted_at = now() where id = ${cur.id}`
    await logChange(tx, { familyId: g.familyId, type: 'REWARD', targetId: cur.id, summary: `상품 '${cur.name}'을(를) 삭제함`, actor: { type: 'GUARDIAN', id: g.id, name: g.displayName } })
  })
  return noContent()
})
