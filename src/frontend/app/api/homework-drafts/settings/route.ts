// 자동 등록 위임 범위: 출처별 자동 등록 / 승인 필요 / 끄기
import { z } from 'zod'
import { api, ok } from '@/lib/server/http'
import { transaction } from '@/lib/server/db'
import { logChange } from '@/lib/server/audit'
import { SOURCES, intakeModes } from '@/lib/server/drafts'

const MODE_NAME = { AUTO: '자동 등록', ASK: '승인 필요', OFF: '끄기' }
const SOURCE_NAME = { TEXT: '학교 공지 글', PHOTO: '알림장 사진', VOICE: '음성' }

export const PUT = api('guardian', async (c) => {
  const b = await c.parse(z.object({ source: z.enum(SOURCES), mode: z.enum(['AUTO', 'ASK', 'OFF']) }))
  const g = c.guardian!
  const modes = await transaction(async (tx) => {
    const before = (await intakeModes(tx, g.familyId))[b.source]
    await tx`
      insert into intake_settings (family_id, source, mode) values (${g.familyId}, ${b.source}, ${b.mode})
      on conflict (family_id, source) do update set mode = excluded.mode, updated_at = now()`
    if (before !== b.mode) await logChange(tx, { familyId: g.familyId, type: 'FAMILY', summary: `${SOURCE_NAME[b.source]} 숙제 등록을 '${MODE_NAME[b.mode]}'(으)로 바꿈`, before: { mode: before }, after: { source: b.source, mode: b.mode }, actor: { type: 'GUARDIAN', id: g.id, name: g.displayName } })
    return intakeModes(tx, g.familyId)
  })
  return ok({ modes })
})
