// API-003 보호자 로그아웃 (세션이 없어도 200)
import { api, ok, COOKIE } from '@/lib/server/http'

export const POST = api('public', async (c) => {
  c.clearCookie(COOKIE.parent)
  return ok({ next: '/login' })
})
