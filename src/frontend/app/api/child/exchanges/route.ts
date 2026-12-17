// API-059 교환 신청 (아이)
import { z } from 'zod'
import { api, ok } from '@/lib/server/http'
import { transaction } from '@/lib/server/db'
import { requestExchange } from '@/lib/server/exchange'
import { serializeExchange } from '@/lib/server/serialize'
import { summarize } from '@/lib/server/points'
import { KID_TEXT } from '@/lib/server/kid-text'

const schema = z.object({
  rewardId: z.string({ required_error: '상품을 골라 주세요.' }),
  expectedCost: z.number({ required_error: '필요 포인트가 없어요.', invalid_type_error: '필요 포인트가 올바르지 않아요.' }).int().min(1),
})

export const POST = api('kid', async (c) => {
  const b = await c.parse(schema)
  const kid = c.kid!
  const r = await transaction((tx) => requestExchange(tx, { familyId: kid.familyId, childId: kid.childId, childName: kid.name, rewardId: b.rewardId, expectedCost: b.expectedCost }))
  return ok({ exchange: serializeExchange(r.exchange), stars: summarize(r.account, true), message: KID_TEXT.exchangeDone }, 201)
})
