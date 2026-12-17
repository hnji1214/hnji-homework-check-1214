// 포인트 원장 엔진 (F-025, T-7, D-2~D-4). 포인트 변경은 반드시 이 모듈을 통한다.
import { randomUUID } from 'node:crypto'
import type { Q, Row } from './db'
import { AppError } from '../shared/errors'
import { trunc } from '../shared/korean'
import type { Actor } from './audit'

export type LedgerType =
  | 'HW_EARN' | 'HW_REVOKE' | 'BONUS' | 'BONUS_REVOKE'
  | 'EXCHANGE' | 'EXCHANGE_REFUND' | 'ADJUST_PLUS' | 'ADJUST_MINUS'

const PLUS = new Set<LedgerType>(['HW_EARN', 'BONUS', 'EXCHANGE_REFUND', 'ADJUST_PLUS'])

export type LedgerInput = {
  familyId: string
  childId: string
  type: LedgerType
  requested: number
  key: string
  reason?: string
  ref?: { homeworkId?: string; exchangeId?: string; bonusPeriodId?: string }
  actor: Actor
  showToChild?: boolean
  id?: string
}

export type LedgerResult = { entry: Row; applied: boolean; debtCreated: number; account: Row }

/** 요약 행 잠금(SELECT FOR UPDATE). 항상 "대상 행 → 요약 행" 순서로 호출한다 (교착 방지) */
export async function lockAccount(q: Q, familyId: string, childId: string): Promise<Row> {
  await q`insert into point_accounts (child_id, family_id) values (${childId}, ${familyId}) on conflict (child_id) do nothing`
  const [a] = await q`select * from point_accounts where child_id = ${childId} for update`
  return a
}

/**
 * 원장 1건 기록 + 요약 갱신을 같은 트랜잭션에서 처리.
 * 더하기는 갚을 포인트부터 메우고, 빼기는 잔액부터 줄인다 (6.4). 같은 key면 기존 행을 돌려주고 갱신하지 않는다(C-7).
 */
export async function applyLedger(q: Q, p: LedgerInput): Promise<LedgerResult> {
  if (!Number.isInteger(p.requested) || p.requested <= 0) throw new AppError('VALIDATION_ERROR', { message: '포인트는 1 이상의 정수여야 합니다.' })
  const account = await lockAccount(q, p.familyId, p.childId)

  const [dup] = await q`select * from point_ledger where idempotency_key = ${p.key}`
  if (dup) return { entry: dup, applied: false, debtCreated: 0, account }

  let appliedBal: number
  let appliedDebt: number
  if (PLUS.has(p.type)) {
    const pay = Math.min(p.requested, account.debt)
    appliedDebt = -pay
    appliedBal = p.requested - pay
  } else if (p.type === 'EXCHANGE') {
    if (account.balance < p.requested) throw new AppError('NOT_ENOUGH_POINTS', { message: '포인트가 부족해요. 거절하거나 포인트를 조정해 주세요.' })
    appliedBal = -p.requested
    appliedDebt = 0
  } else {
    const take = Math.min(p.requested, account.balance)
    appliedBal = -take
    appliedDebt = p.requested - take
  }
  const balanceAfter = account.balance + appliedBal
  const debtAfter = account.debt + appliedDebt
  const id = p.id ?? randomUUID()

  const [entry] = await q`
    insert into point_ledger (id, family_id, child_id, type, requested, applied_to_balance, applied_to_debt,
      balance_after, debt_after, reason, homework_id, exchange_id, bonus_period_id, show_to_child,
      idempotency_key, actor_type, actor_child_id, actor_guardian_id, actor_name)
    values (${id}, ${p.familyId}, ${p.childId}, ${p.type}, ${p.requested}, ${appliedBal}, ${appliedDebt},
      ${balanceAfter}, ${debtAfter}, ${p.reason ? trunc(p.reason, 60) : null},
      ${p.ref?.homeworkId ?? null}, ${p.ref?.exchangeId ?? null}, ${p.ref?.bonusPeriodId ?? null},
      ${p.showToChild ?? true}, ${p.key}, ${p.actor.type},
      ${p.actor.type === 'CHILD' ? p.actor.id ?? null : null},
      ${p.actor.type === 'GUARDIAN' ? p.actor.id ?? null : null},
      ${p.actor.name ? trunc(p.actor.name, 10) : null})
    returning *`
  const [acc] = await q`
    update point_accounts set balance = ${balanceAfter}, debt = ${debtAfter}, updated_at = now()
    where child_id = ${p.childId} returning *`
  return { entry, applied: true, debtCreated: Math.max(appliedDebt, 0), account: acc }
}

/** reserved(사용 예정) 증감. 호출 전 lockAccount 필요 (D-11) */
export async function addReserved(q: Q, childId: string, delta: number): Promise<Row> {
  const [a] = await q`
    update point_accounts set reserved = greatest(reserved + ${delta}, 0), updated_at = now()
    where child_id = ${childId} returning *`
  return a
}

export type PointSummary = { balance: number; reserved: number; available: number; debt?: number }

export function summarize(a: Row, forKid = false): PointSummary {
  const s: PointSummary = { balance: a.balance, reserved: a.reserved, available: Math.max(a.balance - a.reserved, 0) }
  if (!forKid) s.debt = a.debt // 아이 응답에는 debt 필드를 넣지 않는다 (P-3)
  return s
}

export async function getSummary(q: Q, childId: string, forKid = false): Promise<PointSummary> {
  const [a] = await q`select * from point_accounts where child_id = ${childId}`
  return summarize(a ?? { balance: 0, reserved: 0, debt: 0 }, forKid)
}

/** 숙제 1건의 순 적립(적립 - 회수). 회수·재계산 기준 */
export async function netEarned(q: Q, homeworkId: string): Promise<number> {
  const [r] = await q`
    select coalesce(sum(case type when 'HW_EARN' then requested when 'HW_REVOKE' then -requested else 0 end), 0)::int as n
    from point_ledger where homework_id = ${homeworkId}`
  return r.n
}

export async function netBonus(q: Q, periodId: string): Promise<number> {
  const [r] = await q`
    select coalesce(sum(case type when 'BONUS' then requested when 'BONUS_REVOKE' then -requested else 0 end), 0)::int as n
    from point_ledger where bonus_period_id = ${periodId}`
  return r.n
}
