// API-004 현재 세션 정보 (라우팅 분기용)
import { api, ok } from '@/lib/server/http'
import { db } from '@/lib/server/db'
import { deviceFromRequest } from '@/lib/server/session'

export const GET = api('any', async (c) => {
  const q = db()
  const device = await deviceFromRequest(c.req)
  if (c.kid) {
    const [r] = await q`
      select (select count(*) from notifications where child_id = ${c.kid.childId} and read_at is null)::int as unread,
             (select name from families where id = ${c.kid.familyId}) as family_name`
    return ok({
      role: 'CHILD', guardian: null,
      child: { id: c.kid.childId, name: c.kid.name, avatar: c.kid.avatar },
      family: { id: c.kid.familyId, name: r.familyName, hasChild: true },
      deviceLinked: true, unreadNotifications: r.unread,
    })
  }
  const g = c.guardian!
  const [r] = await q`
    select exists (select 1 from children where family_id = ${g.familyId}) as has_child,
           (select count(*) from notifications where guardian_id = ${g.id} and read_at is null)::int as unread`
  return ok({
    role: 'GUARDIAN',
    guardian: { id: g.id, displayName: g.displayName, isOwner: g.isOwner },
    child: null,
    family: { id: g.familyId, name: g.familyName, hasChild: r.hasChild },
    deviceLinked: !!device, unreadNotifications: r.unread,
  })
})
