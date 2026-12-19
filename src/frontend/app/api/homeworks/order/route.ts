// API-042 하루 숙제 순서 저장 (보호자, 기간 숙제 제외). 아이 화면은 이 순서대로 보여 준다
import { z } from 'zod'
import { api, ok } from '@/lib/server/http'
import { transaction } from '@/lib/server/db'
import { AppError } from '@/lib/shared/errors'
import { dateStr, uuid } from '@/lib/shared/schemas'

export const PUT = api('guardian', async (c) => {
  const b = await c.parse(z.object({ date: dateStr, homeworkIds: z.array(uuid).min(1).max(100) }))
  const g = c.guardian!
  return transaction(async (tx) => {
    const rows = await tx`
      select id from homeworks where family_id = ${g.familyId} and deleted_at is null and start_date is null and due_date = ${b.date} order by id for update`
    const have = new Set(rows.map((r) => r.id as string))
    const sent = new Set(b.homeworkIds)
    if (have.size !== sent.size || b.homeworkIds.length !== sent.size || [...have].some((x) => !sent.has(x))) {
      throw new AppError('VALIDATION_ERROR', { message: '숙제 목록이 바뀌었어요. 새로고침한 뒤 다시 해 주세요.', fields: { homeworkIds: '그날 숙제 전체를 보내 주세요.' } })
    }
    // 새로 등록되는 숙제의 순서값은 0이므로, 마지막이 0이 되게 매겨 새 숙제가 맨 아래에 붙게 한다
    const n = b.homeworkIds.length
    for (const [i, id] of b.homeworkIds.entries()) await tx`update homeworks set sort_order = ${i - n + 1} where id = ${id}`
    return ok({ saved: true })
  })
})
