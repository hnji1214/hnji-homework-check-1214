// API-069 칭찬 한마디 작성
import { z } from 'zod'
import { api, ok } from '@/lib/server/http'
import { transaction } from '@/lib/server/db'
import { AppError } from '@/lib/shared/errors'
import { dateStr, uuid } from '@/lib/shared/schemas'
import { getHomework } from '@/lib/server/homework'
import { primaryChild } from '@/lib/server/family-util'
import { notifyChild } from '@/lib/server/notify'
import { kidNotice } from '@/lib/server/kid-text'
import { kstIso } from '@/lib/server/time'

const schema = z.discriminatedUnion('targetType', [
  z.object({ targetType: z.literal('HOMEWORK'), homeworkId: uuid, message: z.string().trim().min(1, '칭찬 문구를 입력해 주세요.').max(100, '칭찬은 100자 이하로 입력해 주세요.') }),
  z.object({ targetType: z.literal('DAY'), date: dateStr, message: z.string().trim().min(1, '칭찬 문구를 입력해 주세요.').max(100, '칭찬은 100자 이하로 입력해 주세요.') }),
])

export const POST = api('guardian', async (c) => {
  const b = await c.parse(schema)
  const g = c.guardian!
  return transaction(async (tx) => {
    let childId: string
    if (b.targetType === 'HOMEWORK') childId = (await getHomework(tx, g.familyId, b.homeworkId)).childId
    else childId = (await primaryChild(tx, g.familyId)).id
    const [ch] = await tx`
      insert into cheers (family_id, child_id, author_guardian_id, author_name, target_type, homework_id, cheer_date, message)
      values (${g.familyId}, ${childId}, ${g.id}, ${g.displayName}, ${b.targetType},
              ${b.targetType === 'HOMEWORK' ? b.homeworkId : null}, ${b.targetType === 'DAY' ? b.date : null}, ${b.message})
      returning *`
    await notifyChild(tx, { familyId: g.familyId, childId, type: 'CHEER', text: `${kidNotice.cheer(g.displayName)} "${b.message}"`, link: '/kid', dedupeKey: `CHEER:${ch.id}` })
    return ok({
      cheer: {
        id: ch.id, targetType: ch.targetType, homeworkId: ch.homeworkId, date: ch.cheerDate, message: ch.message,
        author: { id: g.id, name: g.displayName }, createdAt: kstIso(ch.createdAt),
      },
    }, 201)
  })
})
