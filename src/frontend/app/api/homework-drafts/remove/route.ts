// 자동 등록으로 들어간 숙제 한 번에 삭제 (한 건 또는 한 묶음). 아이가 받은 별은 함께 회수된다
import { z } from 'zod'
import { api, ok } from '@/lib/server/http'
import { transaction } from '@/lib/server/db'
import { AppError } from '@/lib/shared/errors'
import { deleteHomework, getHomework } from '@/lib/server/homework'
import { netEarned } from '@/lib/server/points'
import { uuid } from '@/lib/shared/schemas'

export const POST = api('guardian', async (c) => {
  const b = await c.parse(z.object({ homeworkIds: z.array(uuid).min(1).max(100), dryRun: z.boolean().optional() }))
  const g = c.guardian!
  // dryRun: 지우지 않고 회수될 별만 알려 준다 (확인 창에 쓰는 지금 값)
  const out = await transaction(async (tx) => {
    const rows = await tx`
      select h.id from homework_drafts d join homeworks h on h.id = d.homework_id
      where d.family_id = ${g.familyId} and h.deleted_at is null and h.id = any(${b.homeworkIds}::uuid[]) order by h.id`
    if (!rows.length) throw new AppError('ALREADY_PROCESSED', { message: '이미 삭제된 숙제예요.' })
    let stars = 0
    for (const r of rows) stars += Math.max(await netEarned(tx, r.id), 0)
    if (!b.dryRun) for (const r of rows) await deleteHomework(tx, g.familyId, await getHomework(tx, g.familyId, r.id, true), { type: 'GUARDIAN', id: g.id, name: g.displayName })
    return { count: rows.length, stars }
  })
  return ok(out)
})
