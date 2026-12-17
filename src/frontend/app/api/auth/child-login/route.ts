// API-007 아이 PIN 로그인 (기기 토큰 필요). 5회 실패 시 5분 잠금 + 보호자 알림
import { z } from 'zod'
import { api, ok, COOKIE } from '@/lib/server/http'
import { db } from '@/lib/server/db'
import { TTL, signToken, verifySecret } from '@/lib/server/auth'
import { AppError } from '@/lib/shared/errors'
import { pin, uuid } from '@/lib/shared/schemas'
import { KID_TEXT } from '@/lib/server/kid-text'
import { notifyGuardians } from '@/lib/server/notify'
import { kstIso } from '@/lib/server/time'

export const POST = api('device', async (c) => {
  const b = await c.parse(z.object({ childId: uuid, pin }))
  const q = db()
  const dev = c.device!
  const [child] = await q`select * from children where id = ${b.childId} and family_id = ${dev.familyId}`
  if (!child) throw new AppError('NOT_FOUND', { kidMessage: KID_TEXT.genericError })

  // 잠금이 풀렸으면 실패 횟수를 0으로 되돌린다
  await q`update children set pin_failed_count = 0, pin_locked_until = null where id = ${child.id} and pin_locked_until <= now()`
  const [cur] = await q`select pin_locked_until, pin_locked_until > now() as locked from children where id = ${child.id}`
  if (cur.locked) {
    throw new AppError('PIN_LOCKED', { kidMessage: KID_TEXT.pinLocked, data: { lockedUntil: kstIso(cur.pinLockedUntil) } })
  }

  if (await verifySecret(b.pin, child.pinHash)) {
    await q`update children set pin_failed_count = 0, pin_locked_until = null where id = ${child.id}`
    await q`update child_devices set last_used_at = now() where id = ${dev.id}`
    c.setCookie(COOKIE.kid, await signToken({ cid: child.id, fid: dev.familyId, did: dev.id }, TTL.kid), TTL.kid)
    return ok({ child: { id: child.id, name: child.name, avatar: child.avatar }, next: '/kid' })
  }

  // 원자적으로 실패 횟수 +1, 5회째에 잠금
  const [u] = await q`
    update children set pin_failed_count = pin_failed_count + 1,
      pin_locked_until = case when pin_failed_count + 1 >= 5 then now() + interval '5 minutes' else pin_locked_until end
    where id = ${child.id} and pin_failed_count < 5 returning pin_failed_count, pin_locked_until`
  if (!u || u.pinFailedCount >= 5) {
    const lockedUntil = u?.pinLockedUntil ?? (await q`select pin_locked_until from children where id = ${child.id}`)[0]?.pinLockedUntil
    if (u) {
      await notifyGuardians(q, {
        familyId: dev.familyId, type: 'PIN_LOCKED', text: `${child.name}의 PIN이 5번 틀려 5분간 잠겼어요.`,
        link: '/parent/family', dedupeKey: `PIN_LOCKED:${child.id}:${new Date(lockedUntil).getTime()}`,
      })
    }
    throw new AppError('PIN_LOCKED', { kidMessage: KID_TEXT.pinLocked, data: { lockedUntil: kstIso(lockedUntil) } })
  }
  throw new AppError('INVALID_CREDENTIALS', { kidMessage: KID_TEXT.pinWrong })
})
