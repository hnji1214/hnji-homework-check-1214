// API-042 오늘 숙제 순서 저장 (P1)
import { z } from 'zod'
import { api, ok } from '@/lib/server/http'
import { transaction } from '@/lib/server/db'
import { AppError } from '@/lib/shared/errors'
import { dateStr, uuid } from '@/lib/shared/schemas'
import { todayKst } from '@/lib/server/time'

export const PUT = api('kid', async (c) => {
  const b = await c.parse(z.object({ date: dateStr, homeworkIds: z.array(uuid).min(1).max(100) }))
  const kid = c.kid!
  if (b.date !== todayKst()) throw new AppError('VALIDATION_ERROR', { fields: { date: '오늘 숙제만 순서를 바꿀 수 있습니다.' } })
  return transaction(async (tx) => {
    const rows = await tx`
      select id from homeworks where child_id = ${kid.childId} and deleted_at is null and status <> 'EXCLUDED' and due_date = ${b.date} for update`
    const have = new Set(rows.map((r) => r.id as string))
    const sent = new Set(b.homeworkIds)
    if (have.size !== sent.size || b.homeworkIds.length !== sent.size || [...have].some((x) => !sent.has(x))) {
      throw new AppError('VALIDATION_ERROR', { message: '오늘 숙제 목록과 맞지 않아요.', fields: { homeworkIds: '오늘 숙제 전체를 보내 주세요.' } })
    }
    let i = 1
    for (const id of b.homeworkIds) await tx`update homeworks set sort_order = ${i++} where id = ${id}`
    return ok({ saved: true })
  })
})
