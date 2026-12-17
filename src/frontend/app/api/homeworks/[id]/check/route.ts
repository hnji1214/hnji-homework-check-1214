// API-038 보호자 체크 수정 (날짜 제한 없음)
import { z } from 'zod'
import { api, ok } from '@/lib/server/http'
import { transaction } from '@/lib/server/db'
import { serializeHomework } from '@/lib/server/serialize'
import { getHomework, inJudgedPeriod, setCheck } from '@/lib/server/homework'
import { getSummary } from '@/lib/server/points'

const schema = z.object({
  done: z.boolean({ required_error: '완료 여부를 선택해 주세요.', invalid_type_error: '완료 여부를 선택해 주세요.' }),
  messageToChild: z.string().trim().max(50, '한마디는 50자 이하로 입력해 주세요.').optional(),
})

export const PUT = api<{ id: string }>('guardian', async (c) => {
  const b = await c.parse(schema)
  const g = c.guardian!
  const out = await transaction(async (tx) => {
    const hw = await getHomework(tx, g.familyId, c.params.id, true)
    const r = await setCheck(tx, { familyId: g.familyId, hw, done: b.done, actor: { type: 'GUARDIAN', id: g.id, name: g.displayName }, messageToChild: b.messageToChild })
    return { fresh: await getHomework(tx, g.familyId, hw.id), points: await getSummary(tx, hw.childId), judged: await inJudgedPeriod(tx, hw.childId, hw.dueDate), ...r }
  })
  return ok({ homework: serializeHomework(out.fresh), points: out.points, debtCreated: out.debtCreated, inJudgedPeriod: out.judged, changed: out.changed })
})
