// API-015 이 기기의 아이 프로필 목록 (PIN 입력 전 화면)
import { api, ok } from '@/lib/server/http'
import { db } from '@/lib/server/db'
import { kstIso } from '@/lib/server/time'

export const GET = api('device', async (c) => {
  const q = db()
  const [f] = await q`select name from families where id = ${c.familyId}`
  const kids = await q`
    select id, name, avatar, pin_locked_until, (pin_locked_until > now()) as locked
    from children where family_id = ${c.familyId} order by created_at`
  return ok({
    family: { name: f.name },
    children: kids.map((k) => ({ id: k.id, name: k.name, avatar: k.avatar, locked: k.locked ?? false, lockedUntil: k.locked ? kstIso(k.pinLockedUntil) : null })),
  })
})
