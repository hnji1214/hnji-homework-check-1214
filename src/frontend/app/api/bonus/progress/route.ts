// API-049 진행 중 기간 진행률 (보호자·아이)
import { api, ok } from '@/lib/server/http'
import { db } from '@/lib/server/db'
import { bonusProgress } from '@/lib/server/bonus'
import { primaryChild } from '@/lib/server/family-util'
import { todayKst } from '@/lib/server/time'

export const GET = api('any', async (c) => {
  const q = db()
  const childId = c.kid ? c.kid.childId : (await primaryChild(q, c.familyId)).id
  return ok(await bonusProgress(q, c.familyId, childId, todayKst()))
})
