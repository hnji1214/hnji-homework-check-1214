import { NextResponse, type NextRequest } from 'next/server'
import { ZodError, type ZodType } from 'zod'
import { AppError, ERROR_TABLE } from '../shared/errors'
import { COOKIE } from './auth'
import {
  guardianFromRequest, deviceFromRequest, kidFromRequest, prefersKid,
  type GuardianSession, type KidSession, type DeviceSession,
} from './session'
import { judgePendingSafe } from './bonus'

export type Role = 'public' | 'guardian' | 'owner' | 'kid' | 'device' | 'any'

export type Ctx<P> = {
  req: NextRequest
  params: P
  query: URLSearchParams
  guardian: GuardianSession | null
  kid: KidSession | null
  device: DeviceSession | null
  /** 가족 ID (인증된 세션 기준) */
  familyId: string
  ip: string
  /** 요청 본문 JSON 파싱 + zod 검증 (T-9: text()로 읽고 잘못된 이스케이프 보정) */
  parse: <T>(schema: ZodType<T, any, any>, maxBytes?: number) => Promise<T>
  setCookie: (name: string, value: string, maxAgeSec: number) => void
  clearCookie: (name: string) => void
}

export type Out = { status?: number; data?: Record<string, unknown>; noContent?: boolean }
export const ok = (data: Record<string, unknown> = {}, status = 200): Out => ({ status, data })
export const noContent = (): Out => ({ status: 204, noContent: true })

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])
const MAX_BODY = 1024 * 1024

function originAllowed(req: NextRequest): boolean {
  const origin = req.headers.get('origin')
  if (!origin) return process.env.NODE_ENV !== 'production'
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host')
  const site = process.env.NEXT_PUBLIC_SITE_URL
  try {
    const o = new URL(origin)
    return o.host === host || (!!site && o.origin === new URL(site).origin)
  } catch {
    return false
  }
}

/** Vercel 바디 이스케이프 이슈 대응: 유효하지 않은 `\` 이스케이프 제거 후 재시도 */
export function parseJson(text: string): unknown {
  if (!text.trim()) return {}
  try {
    return JSON.parse(text)
  } catch {
    try {
      return JSON.parse(text.replace(/\\(?!["\\/bfnrtu])/g, ''))
    } catch {
      throw new AppError('BAD_REQUEST', { message: 'JSON 형식이 올바르지 않습니다.' })
    }
  }
}

export function fieldsFromZod(e: ZodError): Record<string, string> {
  const fields: Record<string, string> = {}
  for (const i of e.issues) {
    const k = String(i.path[0] ?? '_')
    if (!fields[k]) fields[k] = i.message && !/^(Invalid|Required|Expected)/.test(i.message) ? i.message : '입력값을 확인해 주세요.'
  }
  return fields
}

function errorResponse(e: unknown, kidApi: boolean): NextResponse {
  let err: AppError
  if (e instanceof AppError) err = e
  else if (e instanceof ZodError) err = new AppError('VALIDATION_ERROR', { fields: fieldsFromZod(e) })
  else {
    // 상세(스택·SQL)는 응답에 싣지 않고 서버 로그에만 기록 (8.2-2, 8.2-10)
    console.error('[api] unexpected', e instanceof Error ? `${e.name}: ${e.message}` : e)
    err = new AppError('INTERNAL_ERROR')
  }
  const kidMessage = err.kidMessage ?? (kidApi ? '앗, 잠깐 문제가 생겼어. 다시 해 볼까?' : undefined)
  const body: Record<string, unknown> = {
    status: 'error',
    error: { code: err.code, message: err.message, ...(kidMessage ? { kidMessage } : {}), ...(err.fields ? { fields: err.fields } : {}) },
  }
  if (err.data) body.data = err.data
  return NextResponse.json(body, { status: ERROR_TABLE[err.code][0] })
}

/**
 * 모든 Route Handler의 공통 진입 (시스템정의서 6.2):
 * Origin 검사 → 쿠키 JWT 검증 → 역할 권한 → (핸들러: zod 검증·업무 처리) → 응답 포맷 변환.
 * 인증 API는 진입 시 미판정 보너스 기간을 먼저 판정한다(실패해도 본 요청 계속, F-030).
 */
export function api<P = Record<string, never>>(role: Role, fn: (c: Ctx<P>) => Promise<Out | void>) {
  return async (req: NextRequest, rc: { params: Promise<P> }): Promise<NextResponse> => {
    const cookiesToSet: { name: string; value: string; maxAge: number }[] = []
    let kidApi = role === 'kid' || role === 'device'
    try {
      if (MUTATING.has(req.method) && !originAllowed(req)) throw new AppError('ORIGIN_MISMATCH')

      let guardian: GuardianSession | null = null
      let kid: KidSession | null = null
      let device: DeviceSession | null = null

      if (role === 'guardian' || role === 'owner') {
        guardian = await guardianFromRequest(req)
        if (!guardian) throw new AppError('UNAUTHORIZED')
        if (role === 'owner' && !guardian.isOwner) throw new AppError('OWNER_ONLY')
      } else if (role === 'kid') {
        kid = await kidFromRequest(req)
        if (!kid) {
          // 기기 연결이 풀렸으면 DEVICE_NOT_LINKED, 세션만 없으면 UNAUTHORIZED
          const d = await deviceFromRequest(req)
          throw new AppError(d ? 'UNAUTHORIZED' : 'DEVICE_NOT_LINKED', { kidMessage: d ? undefined : '보호자에게 기기 연결을 다시 부탁해 줘' })
        }
      } else if (role === 'device') {
        device = await deviceFromRequest(req)
        if (!device) throw new AppError('DEVICE_NOT_LINKED', { kidMessage: '보호자에게 기기 연결을 다시 부탁해 줘' })
      } else if (role === 'any') {
        const [g, k] = await Promise.all([guardianFromRequest(req), kidFromRequest(req)])
        if (g && k) { if (prefersKid(req)) { kid = k } else { guardian = g } }
        else { guardian = g; kid = k }
        if (!guardian && !kid) throw new AppError('UNAUTHORIZED')
        kidApi = !!kid
      }

      const familyId = guardian?.familyId ?? kid?.familyId ?? device?.familyId ?? ''
      if ((guardian || kid) && familyId) await judgePendingSafe(familyId)

      const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || req.headers.get('x-real-ip') || 'unknown'
      const params = (await rc.params) as P

      const ctx: Ctx<P> = {
        req, params, query: req.nextUrl.searchParams, guardian, kid, device, familyId, ip,
        parse: async <T,>(schema: ZodType<T, any, any>, maxBytes = MAX_BODY) => {
          const text = await req.text()
          if (text.length > maxBytes) throw new AppError('PAYLOAD_TOO_LARGE')
          return schema.parse(parseJson(text))
        },
        setCookie: (name, value, maxAge) => { cookiesToSet.push({ name, value, maxAge }) },
        clearCookie: (name) => { cookiesToSet.push({ name, value: '', maxAge: 0 }) },
      }

      const out = (await fn(ctx)) ?? ok()
      const res = out.noContent
        ? new NextResponse(null, { status: 204 })
        : NextResponse.json({ status: 'success', data: out.data ?? {} }, { status: out.status ?? 200 })
      applyCookies(res, cookiesToSet)
      return res
    } catch (e) {
      const res = errorResponse(e, kidApi)
      applyCookies(res, cookiesToSet)
      return res
    }
  }
}

function applyCookies(res: NextResponse, list: { name: string; value: string; maxAge: number }[]) {
  for (const c of list) {
    res.cookies.set(c.name, c.value, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: c.maxAge,
    })
  }
}

export { COOKIE }
