import { z } from 'zod'
import { AVATARS, SUBJECT_COLORS } from './errors'
import { isValidDate } from '../server/time'
import { PASSWORD_MAX, PASSWORD_MIN } from './limits'

const PASSWORD_RANGE = `비밀번호는 ${PASSWORD_MIN}~${PASSWORD_MAX}자로 입력해 주세요.`

export const dateStr = z.string({ required_error: '날짜를 입력해 주세요.' })
  .refine((v) => isValidDate(v), '날짜 형식(YYYY-MM-DD)이 올바르지 않습니다.')
export const uuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 'ID 형식이 올바르지 않습니다.')
export const email = z.string().trim().toLowerCase().email('이메일 형식이 올바르지 않습니다.').max(100, '이메일은 100자 이하로 입력해 주세요.')
export const password = z.string({ required_error: '비밀번호를 입력해 주세요.' }).min(PASSWORD_MIN, PASSWORD_RANGE).max(PASSWORD_MAX, PASSWORD_RANGE)
export const displayName = z.string({ required_error: '표시 이름을 입력해 주세요.' }).trim().min(1, '표시 이름을 입력해 주세요.').max(10, '표시 이름은 10자 이하로 입력해 주세요.')
export const pin = z.string({ required_error: 'PIN을 입력해 주세요.' }).regex(/^\d{4}$/, 'PIN은 숫자 4자리입니다.')
export const avatar = z.enum(AVATARS, { errorMap: () => ({ message: '아바타를 선택해 주세요.' }) })
export const subjectColor = z.enum(SUBJECT_COLORS, { errorMap: () => ({ message: '색상을 선택해 주세요.' }) })
export const points15 = z.number({ invalid_type_error: '포인트는 숫자입니다.' }).int('포인트는 정수입니다.').min(1, '포인트는 1~5입니다.').max(5, '포인트는 1~5입니다.')
export const title30 = z.string({ required_error: '제목을 입력해 주세요.' }).trim().min(1, '제목을 입력해 주세요.').max(30, '제목은 30자 이하로 입력해 주세요.')
export const amount30 = z.string().trim().max(30, '분량은 30자 이하로 입력해 주세요.').nullish()
export const weekdaysSchema = z.array(z.number().int().min(1).max(7), { required_error: '요일을 선택해 주세요.' }).min(1, '요일을 1개 이상 선택해 주세요.').max(7)
