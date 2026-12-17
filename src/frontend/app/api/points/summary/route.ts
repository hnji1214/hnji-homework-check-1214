// API-044 포인트 요약 (아이 응답에는 debt 없음)
import { api, ok } from '@/lib/server/http'
import { db } from '@/lib/server/db'
import { getSummary } from '@/lib/server/points'
import { primaryChild } from '@/lib/server/family-util'

export const GET = api('any', async (c) => {
  const q = db()
  if (c.kid) return ok({ ...(await getSummary(q, c.kid.childId, true)) })
  const child = await primaryChild(q, c.familyId)
  return ok({ ...(await getSummary(q, child.id, false)) })
})
