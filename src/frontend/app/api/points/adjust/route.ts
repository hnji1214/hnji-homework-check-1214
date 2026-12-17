// API-046 보호자 포인트 조정 (PLUS / MINUS)
import { z } from 'zod'
import { randomUUID } from 'node:crypto'
import { api, ok } from '@/lib/server/http'
import { transaction } from '@/lib/server/db'
import { applyLedger, getSummary } from '@/lib/server/points'
import { primaryChild } from '@/lib/server/family-util'
import { serializeLedger } from '@/lib/server/serialize'
import { logChange } from '@/lib/server/audit'
import { notifyChild } from '@/lib/server/notify'
import { kidNotice } from '@/lib/server/kid-text'

const schema = z.object({
  direction: z.enum(['PLUS', 'MINUS'], { errorMap: () => ({ message: '더하기/빼기를 선택해 주세요.' }) }),
  amount: z.number({ invalid_type_error: '포인트는 숫자입니다.', required_error: '포인트를 입력해 주세요.' }).int('포인트는 정수입니다.').min(1, '1~100 사이로 입력해 주세요.').max(100, '1~100 사이로 입력해 주세요.'),
  reason: z.string({ required_error: '사유를 입력해 주세요.' }).trim().min(1, '사유를 입력해 주세요.').max(30, '사유는 30자 이하로 입력해 주세요.'),
  showToChild: z.boolean().optional(),
})

export const POST = api('guardian', async (c) => {
  const b = await c.parse(schema)
  const g = c.guardian!
  return transaction(async (tx) => {
    const child = await primaryChild(tx, g.familyId)
    const id = randomUUID()
    const plus = b.direction === 'PLUS'
    const show = plus ? b.showToChild ?? true : false
    const r = await applyLedger(tx, {
      id, familyId: g.familyId, childId: child.id, type: plus ? 'ADJUST_PLUS' : 'ADJUST_MINUS', requested: b.amount,
      key: `ADJUST:${id}`, reason: b.reason, actor: { type: 'GUARDIAN', id: g.id, name: g.displayName }, showToChild: show,
    })
    await logChange(tx, { familyId: g.familyId, type: 'POINT', targetId: id, summary: `포인트 ${plus ? '+' : '-'}${b.amount} 조정: ${b.reason}`, after: { amount: b.amount, direction: b.direction }, actor: { type: 'GUARDIAN', id: g.id, name: g.displayName } })
    if (plus && show) {
      await notifyChild(tx, { familyId: g.familyId, childId: child.id, type: 'POINTS_GIFT', text: `${kidNotice.gift(g.displayName, b.amount)} 이유: ${b.reason}`, link: '/kid/records', dedupeKey: `POINTS_GIFT:${id}` })
    }
    return ok({ entry: serializeLedger(r.entry), points: await getSummary(tx, child.id), debtCreated: r.debtCreated })
  })
})
