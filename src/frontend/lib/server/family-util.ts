import type { Q, Row } from './db'
import { AppError } from '../shared/errors'

/** MVP는 가족당 아이 1명(D-1). 가장 먼저 만든 아이를 대상으로 한다 */
export async function primaryChild(q: Q, familyId: string): Promise<Row> {
  const [c] = await q`select * from children where family_id = ${familyId} order by created_at limit 1`
  if (!c) throw new AppError('INVALID_STATE', { message: '아이 프로필을 먼저 만들어 주세요.' })
  return c
}

export async function maybeChild(q: Q, familyId: string): Promise<Row | null> {
  const [c] = await q`select * from children where family_id = ${familyId} order by created_at limit 1`
  return c ?? null
}
