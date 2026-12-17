import { COOKIE, TTL, signToken } from './auth'
import type { Ctx } from './http'

/** 보호자 세션 쿠키 발급 (hw_parent, 30일). 세션 버전으로 즉시 무효화 가능 */
export async function issueParentSession<P>(c: Ctx<P>, g: { id: string; familyId: string; sessionVersion: number }) {
  const token = await signToken({ gid: g.id, fid: g.familyId, sv: g.sessionVersion }, TTL.parent)
  c.setCookie(COOKIE.parent, token, TTL.parent)
}
