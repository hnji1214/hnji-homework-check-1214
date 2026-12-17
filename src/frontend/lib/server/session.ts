import type { NextRequest } from 'next/server'
import { db } from './db'
import { COOKIE, verifyToken, sha256 } from './auth'

export type GuardianSession = {
  id: string; familyId: string; familyName: string; isOwner: boolean; displayName: string; email: string
}
export type KidSession = { childId: string; familyId: string; deviceId: string; name: string; avatar: string }
export type DeviceSession = { id: string; familyId: string; label: string }

/** hw_parent: JWT 서명 + 세션 버전 + 가족 소속 확인 */
export async function guardianFromRequest(req: NextRequest): Promise<GuardianSession | null> {
  const p = await verifyToken(req.cookies.get(COOKIE.parent)?.value)
  if (!p || typeof p.gid !== 'string') return null
  const [g] = await db()`
    select g.id, g.family_id, g.email, g.display_name, g.is_owner, g.session_version, f.name as family_name
    from guardians g left join families f on f.id = g.family_id where g.id = ${p.gid}`
  if (!g || !g.familyId || g.sessionVersion !== p.sv) return null
  return { id: g.id, familyId: g.familyId, familyName: g.familyName, isOwner: g.isOwner, displayName: g.displayName, email: g.email }
}

/** hw_device: JWT + DB 해시 일치 + 미해제·미만료 (해제 즉시 반영) */
export async function deviceFromRequest(req: NextRequest): Promise<DeviceSession | null> {
  const token = req.cookies.get(COOKIE.device)?.value
  const p = await verifyToken(token)
  if (!p || typeof p.did !== 'string' || !token) return null
  const [d] = await db()`
    select id, family_id, label from child_devices
    where id = ${p.did} and token_hash = ${sha256(token)} and revoked_at is null and expires_at > now()`
  return d ? { id: d.id, familyId: d.familyId, label: d.label } : null
}

/** hw_kid: JWT + 기기가 아직 유효한지 + 아이 존재 확인 */
export async function kidFromRequest(req: NextRequest): Promise<KidSession | null> {
  const p = await verifyToken(req.cookies.get(COOKIE.kid)?.value)
  if (!p || typeof p.cid !== 'string' || typeof p.did !== 'string') return null
  const [r] = await db()`
    select c.id, c.family_id, c.name, c.avatar, d.id as device_id
    from children c join child_devices d on d.family_id = c.family_id
    where c.id = ${p.cid} and d.id = ${p.did} and d.revoked_at is null and d.expires_at > now()`
  return r ? { childId: r.id, familyId: r.familyId, deviceId: r.deviceId, name: r.name, avatar: r.avatar } : null
}

/** 보호자·아이 세션이 모두 있을 때 요청 경로 접두사(Referer)로 기준 세션 선택 (API-004) */
export function prefersKid(req: NextRequest): boolean {
  const ref = req.headers.get('referer')
  if (!ref) return false
  try {
    return new URL(ref).pathname.startsWith('/kid')
  } catch {
    return false
  }
}
