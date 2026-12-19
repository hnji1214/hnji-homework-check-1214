// 공통 에러 코드 (API스펙 "공통 에러 코드" 26종, 시스템정의서 8장)
export const ERROR_TABLE = {
  BAD_REQUEST: [400, '잘못된 요청입니다.'],
  VALIDATION_ERROR: [400, '입력값을 확인해 주세요.'],
  UNAUTHORIZED: [401, '로그인이 필요합니다.'],
  INVALID_CREDENTIALS: [401, '이메일 또는 비밀번호가 올바르지 않습니다.'],
  DEVICE_NOT_LINKED: [401, '연결된 아이 기기가 아닙니다. 보호자에게 기기 연결을 요청해 주세요.'],
  FORBIDDEN: [403, '권한이 없습니다.'],
  OWNER_ONLY: [403, '소유자만 할 수 있습니다.'],
  PAST_DUE: [403, '마감이 지난 숙제입니다.'],
  ORIGIN_MISMATCH: [403, '허용되지 않은 요청 출처입니다.'],
  NOT_FOUND: [404, '찾을 수 없습니다.'],
  CONFLICT: [409, '이미 존재하거나 충돌하는 값입니다.'],
  EMAIL_EXISTS: [409, '이미 가입된 이메일입니다.'],
  ALREADY_IN_FAMILY: [409, '이미 다른 가족에 속한 계정입니다.'],
  CHILD_LIMIT: [409, '아이 프로필은 1개까지 만들 수 있습니다.'],
  INVALID_STATE: [409, '현재 상태에서는 할 수 없는 동작입니다.'],
  ALREADY_PROCESSED: [409, '다른 보호자가 먼저 처리했습니다.'],
  NOT_ENOUGH_POINTS: [409, '쓸 수 있는 포인트가 부족합니다.'],
  REWARD_UNAVAILABLE: [409, '품절되었거나 삭제된 상품입니다.'],
  PRICE_CHANGED: [409, '필요 포인트가 바뀌었습니다.'],
  LIMIT_EXCEEDED: [409, '개수 제한을 넘었습니다.'],
  HAS_PENDING_EXCHANGE: [409, '신청 대기 중인 교환이 있는 상품입니다.'],
  INVITE_INVALID: [410, '만료되었거나 사용할 수 없는 초대 링크입니다.'],
  PAYLOAD_TOO_LARGE: [413, '용량이 너무 큽니다.'],
  PIN_LOCKED: [423, 'PIN이 잠겨 있습니다. 잠시 후 다시 시도해 주세요.'],
  RATE_LIMITED: [429, '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.'],
  INTERNAL_ERROR: [500, '서버 내부 오류가 발생했습니다.'],
} as const

export type ErrorCode = keyof typeof ERROR_TABLE

export type AppErrorInit = {
  message?: string
  kidMessage?: string
  fields?: Record<string, string>
  data?: Record<string, unknown>
}

export class AppError extends Error {
  readonly code: ErrorCode
  readonly status: number
  readonly kidMessage?: string
  readonly fields?: Record<string, string>
  readonly data?: Record<string, unknown>

  constructor(code: ErrorCode, init: AppErrorInit = {}) {
    super(init.message ?? ERROR_TABLE[code][1])
    this.code = code
    this.status = ERROR_TABLE[code][0]
    this.kidMessage = init.kidMessage
    this.fields = init.fields
    this.data = init.data
  }
}

export const AVATARS = ['bear', 'rabbit', 'cat', 'dog', 'penguin', 'fox', 'lion', 'panda', 'dino', 'robot', 'star', 'flower', 'wolf'] as const
export const SUBJECT_COLORS = ['korean', 'math', 'english', 'science', 'social', 'reading', 'academy', 'etc'] as const
