// 자동 등록 거절: 숙제로 만들지 않고 이력에만 남긴다
import { z } from 'zod'
import { api, ok } from '@/lib/server/http'
import { transaction } from '@/lib/server/db'
import { rejectDraft } from '@/lib/server/drafts'
import { uuid } from '@/lib/shared/schemas'

export const POST = api('guardian', async (c) => {
  const b = await c.parse(z.object({ id: uuid }))
  const g = c.guardian!
  await transaction((tx) => rejectDraft(tx, { familyId: g.familyId, id: b.id, guardianId: g.id }))
  return ok()
})
