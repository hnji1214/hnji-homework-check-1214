// API-054 상품 목록(보호자) / API-055 상품 등록
import { z } from 'zod'
import { api, ok } from '@/lib/server/http'
import { db, transaction } from '@/lib/server/db'
import { AppError } from '@/lib/shared/errors'
import { serializeReward } from '@/lib/server/serialize'
import { SAMPLE_REWARDS } from '@/lib/server/kid-text'
import { logChange } from '@/lib/server/audit'

const CASH_LIKE = /\d\s*원|용돈|현금|상품권|기프트/

const rewardFields = {
  name: z.string({ required_error: '상품 이름을 입력해 주세요.' }).trim().min(1, '상품 이름을 입력해 주세요.').max(20, '상품 이름은 20자 이하로 입력해 주세요.'),
  cost: z.number({ required_error: '필요 포인트를 입력해 주세요.', invalid_type_error: '필요 포인트는 숫자입니다.' }).int('필요 포인트는 정수입니다.').min(1, '필요 포인트는 1~1000입니다.').max(1000, '필요 포인트는 1~1000입니다.'),
  emoji: z.string().trim().min(1).max(30).nullish(),
  description: z.string().trim().max(50, '설명은 50자 이하로 입력해 주세요.').nullish(),
}

export const GET = api('guardian', async (c) => {
  const q = db()
  const rows = await q`
    select r.*, (select count(*)::int from exchanges e where e.reward_id = r.id and e.status = 'REQUESTED') as pending_count
    from rewards r where r.family_id = ${c.familyId} and r.deleted_at is null order by r.sort_order, r.created_at`
  return ok({
    rewards: rows.map(serializeReward),
    ...(c.query.get('includeSamples') === 'true' ? { samples: SAMPLE_REWARDS } : {}),
  })
})

export const POST = api('guardian', async (c) => {
  const b = await c.parse(z.object({ ...rewardFields, imageId: z.string().nullish() }))
  const g = c.guardian!
  const emoji = b.emoji
  if (!emoji) throw new AppError('VALIDATION_ERROR', { fields: { emoji: '아이콘을 선택해 주세요.' } })
  const r = await transaction(async (tx) => {
    await tx`select id from families where id = ${g.familyId} for update`
    const [n] = await tx`select count(*)::int as n, coalesce(max(sort_order), 0)::int as mx from rewards where family_id = ${g.familyId} and deleted_at is null`
    if (n.n >= 50) throw new AppError('LIMIT_EXCEEDED', { message: '상품은 50개까지 만들 수 있습니다.' })
    const [row] = await tx`
      insert into rewards (family_id, name, cost, emoji, description, sort_order)
      values (${g.familyId}, ${b.name}, ${b.cost}, ${emoji}, ${b.description || null}, ${n.mx + 1}) returning *`
    await logChange(tx, { familyId: g.familyId, type: 'REWARD', targetId: row.id, summary: `상품 '${row.name}'(${row.cost}포인트)을 등록함`, actor: { type: 'GUARDIAN', id: g.id, name: g.displayName } })
    return row
  })
  return ok({ reward: serializeReward({ ...r, pendingCount: 0 }), cashLikeWarning: CASH_LIKE.test(b.name) }, 201)
})
