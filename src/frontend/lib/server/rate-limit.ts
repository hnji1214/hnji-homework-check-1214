import { db, type Q } from './db'
import { sha256 } from './auth'
import { AppError } from '../shared/errors'

export type Scope = 'LOGIN' | 'SIGNUP' | 'PASSWORD_RESET' | 'INVITE_LOOKUP' | 'INTAKE'

/** 1분 단위 구간 카운터 기록 (T-6, D-10). 키 원문은 저장하지 않는다 */
export async function hit(scope: Scope, key: string, q: Q = db()): Promise<void> {
  await q`
    insert into rate_limits (scope, key_hash, bucket_start)
    values (${scope}, ${sha256(key)}, date_trunc('minute', now()))
    on conflict (scope, key_hash, bucket_start) do update set hit_count = rate_limits.hit_count + 1`
}

/** 최근 minutes분(기본 10분) 합계가 한도 이상이면 RATE_LIMITED */
export async function assertNotLimited(scope: Scope, key: string, limit: number, q: Q = db(), minutes = 10): Promise<void> {
  const [r] = await q`
    select coalesce(sum(hit_count), 0)::int as n from rate_limits
    where scope = ${scope} and key_hash = ${sha256(key)} and bucket_start > now() - make_interval(mins => ${minutes})`
  if (r.n >= limit) throw new AppError('RATE_LIMITED')
}
