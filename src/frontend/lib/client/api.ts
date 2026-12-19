// 브라우저용 API 호출 래퍼. 쿠키 인증(같은 도메인)이라 별도 토큰 처리는 없다.
// 성공이면 data 를 돌려주고, 실패면 ApiError 를 던진다.

export class ApiError extends Error {
  status: number
  code: string
  kidMessage?: string
  fields?: Record<string, string>
  data?: Record<string, unknown>
  constructor(status: number, code: string, message: string, extra?: { kidMessage?: string; fields?: Record<string, string>; data?: Record<string, unknown> }) {
    super(message)
    this.status = status
    this.code = code
    this.kidMessage = extra?.kidMessage
    this.fields = extra?.fields
    this.data = extra?.data
  }
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

/* 저장 중 표시용: 진행 중인 쓰기(POST/PUT/PATCH/DELETE) 요청 수 */
let pending = 0
let lastWriteAt = 0
const listeners = new Set<(n: number) => void>()
export const subscribePending = (fn: (n: number) => void) => {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}
/** 쓰기 요청이 진행 중이거나 막 끝났는지 (자동 새로고침이 입력 중인 화면을 덮어쓰지 않게 확인) */
export const isBusy = () => pending > 0 || Date.now() - lastWriteAt < 3000
const bump = (d: number) => {
  pending += d
  listeners.forEach((f) => f(pending))
}

async function call<T>(method: Method, url: string, body?: unknown): Promise<T> {
  // 쓰기 직후 3초 안의 조회(화면 갱신)도 '반영 중'으로 함께 보여 준다
  const track = method !== 'GET' || pending > 0 || Date.now() - lastWriteAt < 3000
  if (!track) return run<T>(method, url, body)
  bump(1)
  try {
    return await run<T>(method, url, body)
  } finally {
    if (method !== 'GET') lastWriteAt = Date.now()
    bump(-1)
  }
}

async function run<T>(method: Method, url: string, body?: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch(url, {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, 'NETWORK', '네트워크 연결을 확인해 주세요.', { kidMessage: '앗, 인터넷이 끊겼나 봐. 다시 해 볼까?' })
  }
  if (res.status === 204) return undefined as T
  let json: { status?: string; data?: T; error?: { code: string; message: string; kidMessage?: string; fields?: Record<string, string> } } | null = null
  try {
    json = await res.json()
  } catch {
    /* 본문 없음 */
  }
  if (!res.ok || !json || json.status !== 'success') {
    const e = json?.error
    throw new ApiError(res.status, e?.code ?? 'INTERNAL_ERROR', e?.message ?? '잠깐 문제가 생겼어요. 다시 시도해 주세요.', {
      kidMessage: e?.kidMessage,
      fields: e?.fields,
      data: (json as { data?: Record<string, unknown> } | null)?.data,
    })
  }
  return json.data as T
}

export const http = {
  get: <T>(url: string) => call<T>('GET', url),
  post: <T>(url: string, body?: unknown) => call<T>('POST', url, body ?? {}),
  put: <T>(url: string, body?: unknown) => call<T>('PUT', url, body ?? {}),
  patch: <T>(url: string, body?: unknown) => call<T>('PATCH', url, body ?? {}),
  del: <T>(url: string, body?: unknown) => call<T>('DELETE', url, body),
}

/** 화면에 보여 줄 오류 문구 (아이 화면이면 kidMessage 우선) */
export function errText(e: unknown, kid = false): string {
  // 입력값 오류는 '입력값을 확인해 주세요' 대신 어느 칸이 왜 틀렸는지 보여 준다
  if (e instanceof ApiError) return (kid && e.kidMessage) || (e.fields && Object.values(e.fields)[0]) || e.message
  return kid ? '앗, 잠깐 문제가 생겼어. 다시 해 볼까?' : '잠깐 문제가 생겼어요. 다시 시도해 주세요.'
}

export const isApiError = (e: unknown, code?: string): e is ApiError => e instanceof ApiError && (!code || e.code === code)
