// API-012 연결 기기 목록 / API-013 이 기기를 아이 기기로 연결
import { z } from 'zod'
import { api, ok, COOKIE } from '@/lib/server/http'
import { db } from '@/lib/server/db'
import { TTL, sha256, signToken, verifyToken } from '@/lib/server/auth'
import { AppError } from '@/lib/shared/errors'
import { deviceFromRequest } from '@/lib/server/session'
import { kstIso } from '@/lib/server/time'
import { logChange } from '@/lib/server/audit'
import { randomUUID } from 'node:crypto'

const dev = (d: Record<string, any>, currentId: string | null) => ({
  id: d.id, label: d.label, linkedAt: kstIso(d.linkedAt), lastUsedAt: kstIso(d.lastUsedAt),
  expiresAt: kstIso(d.expiresAt), isCurrent: d.id === currentId,
})

export const GET = api('guardian', async (c) => {
  const p = await verifyToken(c.req.cookies.get(COOKIE.device)?.value)
  const rows = await db()`
    select * from child_devices where family_id = ${c.familyId} and revoked_at is null and expires_at > now()
    order by linked_at desc`
  return ok({ devices: rows.map((d) => dev(d, typeof p?.did === 'string' ? p.did : null)) })
})

export const POST = api('guardian', async (c) => {
  const b = await c.parse(z.object({ label: z.string({ required_error: '기기 이름을 입력해 주세요.' }).trim().min(1, '기기 이름을 입력해 주세요.').max(20, '기기 이름은 20자 이하로 입력해 주세요.') }))
  const g = c.guardian!
  if (await deviceFromRequest(c.req)) throw new AppError('CONFLICT', { message: '이미 연결된 기기입니다.' })
  const q = db()
  const id = randomUUID()
  const token = await signToken({ did: id, fid: g.familyId }, TTL.device)
  const [d] = await q`
    insert into child_devices (id, family_id, label, token_hash, linked_by_guardian_id, expires_at)
    values (${id}, ${g.familyId}, ${b.label}, ${sha256(token)}, ${g.id}, now() + interval '90 days') returning *`
  await logChange(q, { familyId: g.familyId, type: 'FAMILY', targetId: id, summary: `아이 기기(${b.label})를 연결함`, actor: { type: 'GUARDIAN', id: g.id, name: g.displayName } })
  c.setCookie(COOKIE.device, token, TTL.device)
  c.clearCookie(COOKIE.parent) // 이 기기는 아이 기기로 전환: 보호자 쿠키 삭제
  return ok({ device: dev(d, id), next: '/kid/login' }, 201)
})
