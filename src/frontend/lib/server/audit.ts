import type { Q } from './db'
import { trunc } from '../shared/korean'

export type Actor = { type: 'GUARDIAN' | 'CHILD' | 'SYSTEM'; id?: string | null; name?: string | null }
export type LogType = 'HOMEWORK' | 'CHECK' | 'POINT' | 'REWARD' | 'EXCHANGE' | 'BONUS' | 'FAMILY'

/** 변경 이력 기록 (F-011, C-4). 추가 전용 */
export async function logChange(
  q: Q,
  p: { familyId: string; type: LogType; targetId?: string | null; summary: string; before?: unknown; after?: unknown; actor: Actor },
): Promise<void> {
  await q`
    insert into change_logs (family_id, type, target_id, summary, before_data, after_data,
                             actor_type, actor_guardian_id, actor_child_id, actor_name)
    values (${p.familyId}, ${p.type}, ${p.targetId ?? null}, ${trunc(p.summary, 100)},
            ${p.before === undefined ? null : q.json(p.before as never)},
            ${p.after === undefined ? null : q.json(p.after as never)},
            ${p.actor.type},
            ${p.actor.type === 'GUARDIAN' ? p.actor.id ?? null : null},
            ${p.actor.type === 'CHILD' ? p.actor.id ?? null : null},
            ${trunc(p.actor.name ?? '시스템', 10)})`
}
