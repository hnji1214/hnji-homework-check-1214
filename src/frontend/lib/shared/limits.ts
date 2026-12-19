// 화면과 서버가 함께 쓰는 입력 제한. 안내 문구의 숫자도 여기 값만 쓴다
export const PASSWORD_MIN = 8
export const PASSWORD_MAX = 64
export const PASSWORD_HINT = `${PASSWORD_MIN}자 이상`

/** 초대 코드: 32바이트 base64url = 43자 (lib/server/auth randomCode) */
export const INVITE_CODE_RE = /^[A-Za-z0-9_-]{43}$/
export type InviteInvalidReason = 'MALFORMED' | 'NOT_FOUND' | 'USED' | 'EXPIRED' | 'REVOKED'
