// API-070 칭찬 수정 / API-071 칭찬 삭제 (작성자만)
import { z } from 'zod'
import { api, ok, noContent } from '@/lib/server/http'
import { db } from '@/lib/server/db'
import { AppError } from '@/lib/shared/errors'
import { uuid } from '@/lib/shared/schemas'
import { kstIso } from '@/lib/server/time'

async function mine(familyId: string, guardianId: string, rawId: string) {
  const id = uuid.safeParse(rawId)
  if (!id.success) throw new AppError('NOT_FOUND')
  const [ch] = await db()`select * from cheers where id = ${id.data} and family_id = ${familyId}`
  if (!ch) throw new AppError('NOT_FOUND')
  if (ch.authorGuardianId !== guardianId) throw new AppError('FORBIDDEN', { message: '작성자만 수정·삭제할 수 있습니다.' })
  return ch
}

export const PATCH = api<{ id: string }>('guardian', async (c) => {
  const b = await c.parse(z.object({ message: z.string().trim().min(1, '칭찬 문구를 입력해 주세요.').max(100, '칭찬은 100자 이하로 입력해 주세요.') }))
  const g = c.guardian!
  const ch = await mine(g.familyId, g.id, c.params.id)
  const [u] = await db()`update cheers set message = ${b.message} where id = ${ch.id} returning *`
  return ok({
    cheer: { id: u.id, targetType: u.targetType, homeworkId: u.homeworkId, date: u.cheerDate, message: u.message, author: { id: g.id, name: g.displayName }, createdAt: kstIso(u.createdAt) },
  })
})

export const DELETE = api<{ id: string }>('guardian', async (c) => {
  const g = c.guardian!
  const ch = await mine(g.familyId, g.id, c.params.id)
  await db()`delete from cheers where id = ${ch.id}` // 아이 화면에서도 사라짐
  return noContent()
})
