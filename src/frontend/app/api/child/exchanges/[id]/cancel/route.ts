// API-060 교환 신청 취소 (아이, P1)
import { api, ok } from '@/lib/server/http'
import { transaction } from '@/lib/server/db'
import { cancelByChild } from '@/lib/server/exchange'
import { serializeExchange } from '@/lib/server/serialize'
import { summarize } from '@/lib/server/points'
import { KID_TEXT } from '@/lib/server/kid-text'

export const POST = api<{ id: string }>('kid', async (c) => {
  const kid = c.kid!
  const r = await transaction((tx) => cancelByChild(tx, { familyId: kid.familyId, childId: kid.childId, childName: kid.name, id: c.params.id }))
  return ok({ exchange: serializeExchange(r.exchange), stars: summarize(r.account, true), message: KID_TEXT.exchangeCanceled })
})
