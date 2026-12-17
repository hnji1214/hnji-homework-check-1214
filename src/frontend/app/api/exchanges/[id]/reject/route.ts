// API-063 거절 (보호자)
import { z } from 'zod'
import { api, ok } from '@/lib/server/http'
import { transaction } from '@/lib/server/db'
import { reject } from '@/lib/server/exchange'
import { serializeExchange } from '@/lib/server/serialize'
import { summarize } from '@/lib/server/points'

export const POST = api<{ id: string }>('guardian', async (c) => {
  const b = await c.parse(z.object({ messageToChild: z.string().trim().max(50, '한마디는 50자 이하로 입력해 주세요.').optional() }))
  const g = c.guardian!
  const base = { familyId: g.familyId, id: c.params.id, actor: { type: 'GUARDIAN' as const, id: g.id, name: g.displayName } }
  const r = await transaction((tx) => reject(tx, { ...base, message: b.messageToChild }))
  return ok({ exchange: serializeExchange(r.exchange), points: summarize(r.account) })
})
