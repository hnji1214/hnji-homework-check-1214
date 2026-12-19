import { db } from './db'
import { AppError } from '../shared/errors'
import { INVITE_CODE_RE, type InviteInvalidReason } from '../shared/limits'

const MESSAGE: Record<InviteInvalidReason, string> = {
  MALFORMED: '초대 링크 형식이 올바르지 않습니다.',
  NOT_FOUND: '존재하지 않는 초대 링크입니다.',
  USED: '이미 사용한 초대 링크입니다.',
  EXPIRED: '기간이 지난 초대 링크입니다.',
  REVOKED: '보낸 분이 취소한 초대 링크입니다.',
}

/** 쓸 수 없는 초대 코드의 이유를 찾아 오류로 만든다. 코드는 256비트 난수라 이유를 알려 줘도 추측에 도움이 되지 않는다 */
export async function inviteInvalid(code: string): Promise<AppError> {
  let reason: InviteInvalidReason = 'MALFORMED'
  if (INVITE_CODE_RE.test(code)) {
    const [i] = await db()`select used_at, revoked_at from invites where code = ${code}`
    reason = !i ? 'NOT_FOUND' : i.usedAt ? 'USED' : i.revokedAt ? 'REVOKED' : 'EXPIRED'
  }
  return new AppError('INVITE_INVALID', { message: MESSAGE[reason], data: { reason } })
}
