// 자동 등록 승인 (그대로 또는 고쳐서). 여러 건이면 모두 되거나 모두 안 된다
import { z } from 'zod'
import { api, ok } from '@/lib/server/http'
import { transaction } from '@/lib/server/db'
import { approveDraft } from '@/lib/server/drafts'
import { amount30, dateStr, points15, title30, uuid } from '@/lib/shared/schemas'

const edit = z.object({ subjectId: uuid.optional(), title: title30, amount: amount30, startDate: dateStr.nullish(), dueDate: dateStr, points: points15 })
const schema = z.union([z.object({ id: uuid, edit }), z.object({ ids: z.array(uuid).min(1).max(100) })])

export const POST = api('guardian', async (c) => {
  const b = await c.parse(schema)
  const g = c.guardian!
  const actor = { type: 'GUARDIAN' as const, id: g.id, name: g.displayName }
  const homeworkIds = await transaction(async (tx) => {
    if ('edit' in b) return [await approveDraft(tx, { familyId: g.familyId, id: b.id, edit: b.edit, actor })]
    const out: string[] = []
    for (const id of [...new Set(b.ids)].sort()) out.push(await approveDraft(tx, { familyId: g.familyId, id, actor }))
    return out
  })
  return ok({ homeworkIds })
})
