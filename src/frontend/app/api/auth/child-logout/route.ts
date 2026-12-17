// API-008 아이 나가기: hw_kid만 삭제, hw_device는 유지 (프로필 선택 화면으로)
import { api, ok, COOKIE } from '@/lib/server/http'

export const POST = api('public', async (c) => {
  c.clearCookie(COOKIE.kid)
  return ok({ next: '/kid/login' })
})
