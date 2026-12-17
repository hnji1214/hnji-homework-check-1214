import type { Q } from './db'
import { trunc } from '../shared/korean'

export type NotiType =
  | 'CHECK_CHANGED' | 'CHEER' | 'POINTS_GIFT' | 'BONUS_RESULT'
  | 'EXCHANGE_REQUESTED' | 'EXCHANGE_CANCELED_BY_CHILD'
  | 'EXCHANGE_APPROVED' | 'EXCHANGE_REJECTED' | 'EXCHANGE_DELIVERED' | 'EXCHANGE_REFUNDED'
  | 'GUARDIAN_JOINED' | 'PIN_LOCKED'

type Base = { familyId: string; type: NotiType; text: string; link?: string; dedupeKey: string }

/** 아이 알림 (같은 dedupeKey는 한 번만, F-041) */
export async function notifyChild(q: Q, p: Base & { childId: string }): Promise<void> {
  await q`
    insert into notifications (family_id, recipient_type, child_id, type, text, link, dedupe_key)
    values (${p.familyId}, 'CHILD', ${p.childId}, ${p.type}, ${trunc(p.text, 200)}, ${p.link ?? null}, ${trunc(p.dedupeKey, 100)})
    on conflict (child_id, dedupe_key) where child_id is not null do nothing`
}

/** 가족 보호자 전원에게 수신자별 행 생성 */
export async function notifyGuardians(q: Q, p: Base & { exceptGuardianId?: string }): Promise<void> {
  const list = await q`select id from guardians where family_id = ${p.familyId} and id is distinct from ${p.exceptGuardianId ?? null}`
  for (const g of list) {
    await q`
      insert into notifications (family_id, recipient_type, guardian_id, type, text, link, dedupe_key)
      values (${p.familyId}, 'GUARDIAN', ${g.id}, ${p.type}, ${trunc(p.text, 200)}, ${p.link ?? null}, ${trunc(p.dedupeKey, 100)})
      on conflict (guardian_id, dedupe_key) where guardian_id is not null do nothing`
  }
}
