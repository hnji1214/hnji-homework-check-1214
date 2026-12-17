// API-052 판정 결과 직접 수정 (PAY / REVOKE)
import { z } from 'zod'
import { api, ok } from '@/lib/server/http'
import { db } from '@/lib/server/db'
import { overridePeriod } from '@/lib/server/bonus'
import { getSummary } from '@/lib/server/points'
import { serializePeriod } from '@/lib/server/serialize'

const schema = z.object({
  action: z.enum(['PAY', 'REVOKE'], { errorMap: () => ({ message: '지급/회수를 선택해 주세요.' }) }),
  reason: z.string({ required_error: '사유를 입력해 주세요.' }).trim().min(1, '사유를 입력해 주세요.').max(30, '사유는 30자 이하로 입력해 주세요.'),
})

export const POST = api<{ id: string }>('guardian', async (c) => {
  const b = await c.parse(schema)
  const g = c.guardian!
  const r = await overridePeriod(g.familyId, c.params.id, b.action, b.reason, { id: g.id, name: g.displayName })
  return ok({ period: serializePeriod(r.period), changed: r.changed, points: await getSummary(db(), r.childId) })
})
