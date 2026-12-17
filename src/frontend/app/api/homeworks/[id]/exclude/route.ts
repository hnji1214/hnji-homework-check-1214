// API-036 제외 처리 / API-037 제외 취소
import { z } from 'zod'
import { api, ok } from '@/lib/server/http'
import { transaction } from '@/lib/server/db'
import { serializeHomework } from '@/lib/server/serialize'
import { excludeHomework, getHomework, inJudgedPeriod, unexcludeHomework } from '@/lib/server/homework'
import { getSummary } from '@/lib/server/points'

const body = z.object({ reason: z.string().trim().max(20, '사유는 20자 이하로 입력해 주세요.').optional() })

async function run(c: Parameters<Parameters<typeof api<{ id: string }>>[1]>[0], exclude: boolean) {
  const g = c.guardian!
  const reason = exclude ? (await c.parse(body)).reason : undefined
  const actor = { type: 'GUARDIAN' as const, id: g.id, name: g.displayName }
  const out = await transaction(async (tx) => {
    const hw = await getHomework(tx, g.familyId, c.params.id, true)
    if (exclude) await excludeHomework(tx, g.familyId, hw, reason, actor)
    else await unexcludeHomework(tx, g.familyId, hw, actor)
    return { fresh: await getHomework(tx, g.familyId, hw.id), points: await getSummary(tx, hw.childId), judged: await inJudgedPeriod(tx, hw.childId, hw.dueDate) }
  })
  return ok({ homework: serializeHomework(out.fresh), points: out.points, inJudgedPeriod: out.judged })
}

export const POST = api<{ id: string }>('guardian', (c) => run(c, true))
export const DELETE = api<{ id: string }>('guardian', (c) => run(c, false))
