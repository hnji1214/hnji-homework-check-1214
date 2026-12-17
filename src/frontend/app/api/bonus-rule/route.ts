// API-047 보너스 규칙 조회 / API-048 저장 (변경은 다음 기간부터, F-028)
import { z } from 'zod'
import { api, ok } from '@/lib/server/http'
import { db, transaction, type Q } from '@/lib/server/db'
import { AppError } from '@/lib/shared/errors'
import { dateStr } from '@/lib/shared/schemas'
import { addDays, mondayOf, monthStart, todayKst } from '@/lib/server/time'
import { nextRule, periodFor, ruleAt } from '@/lib/server/bonus'
import { serializeRule } from '@/lib/server/serialize'
import { logChange } from '@/lib/server/audit'

async function view(q: Q, familyId: string, today: string) {
  return { current: serializeRule(await ruleAt(q, familyId, today)), next: serializeRule(await nextRule(q, familyId, today)) }
}

export const GET = api('guardian', async (c) => ok(await view(db(), c.familyId, todayKst())))

const schema = z.object({
  enabled: z.boolean({ required_error: '사용 여부를 선택해 주세요.' }),
  periodType: z.enum(['WEEKLY', 'MONTHLY', 'CUSTOM'], { errorMap: () => ({ message: '기간 유형을 선택해 주세요.' }) }),
  customStart: dateStr.optional(), customEnd: dateStr.optional(),
  criteriaType: z.enum(['RATE', 'COUNT'], { errorMap: () => ({ message: '기준 유형을 선택해 주세요.' }) }),
  criteriaValue: z.number({ invalid_type_error: '기준값은 숫자입니다.' }).int('기준값은 정수입니다.'),
  bonusPoints: z.number({ invalid_type_error: '보너스 포인트는 숫자입니다.' }).int('보너스 포인트는 정수입니다.').min(1, '1~100 사이로 입력해 주세요.').max(100, '1~100 사이로 입력해 주세요.'),
})

export const PUT = api('guardian', async (c) => {
  const b = await c.parse(schema)
  const g = c.guardian!
  const today = todayKst()
  const fields: Record<string, string> = {}
  if (b.criteriaType === 'RATE' && (b.criteriaValue < 50 || b.criteriaValue > 100)) fields.criteriaValue = '완수율은 50~100%입니다.'
  if (b.criteriaType === 'COUNT' && (b.criteriaValue < 1 || b.criteriaValue > 200)) fields.criteriaValue = '완료 개수는 1~200개입니다.'
  if (b.periodType === 'CUSTOM') {
    if (!b.customStart || !b.customEnd) fields.customStart = '직접 지정은 시작일과 종료일이 필요합니다.'
    else if (b.customEnd < b.customStart) fields.customEnd = '종료일은 시작일 이후여야 합니다.'
    else if (b.customEnd < today) fields.customEnd = '종료일은 오늘 이후여야 합니다.'
  }
  if (Object.keys(fields).length) throw new AppError('VALIDATION_ERROR', { fields })

  return transaction(async (tx) => {
    const cur = await ruleAt(tx, g.familyId, today)
    const draft = { periodType: b.periodType, customStart: b.customStart ?? null, customEnd: b.customEnd ?? null }
    const upsert = (from: string) => tx`
      insert into bonus_rules (family_id, enabled, period_type, custom_start, custom_end, criteria_type, criteria_value, bonus_points, effective_from, created_by_guardian_id)
      values (${g.familyId}, ${b.enabled}, ${b.periodType}, ${draft.customStart}, ${draft.customEnd}, ${b.criteriaType}, ${b.criteriaValue}, ${b.bonusPoints}, ${from}, ${g.id})
      on conflict (family_id, effective_from) do update set enabled = excluded.enabled, period_type = excluded.period_type,
        custom_start = excluded.custom_start, custom_end = excluded.custom_end, criteria_type = excluded.criteria_type,
        criteria_value = excluded.criteria_value, bonus_points = excluded.bonus_points, created_by_guardian_id = excluded.created_by_guardian_id`
    let appliesFrom: string
    await tx`delete from bonus_rules where family_id = ${g.familyId} and effective_from > ${today}` // 예약된 변경은 새 저장으로 대체
    if (!cur || !cur.enabled) {
      // 꺼짐 → 켜짐: 이번 기간부터 적용. 꺼진 채 저장: 오늘부터
      appliesFrom = !b.enabled ? today : b.periodType === 'WEEKLY' ? mondayOf(today) : b.periodType === 'MONTHLY' ? monthStart(today) : b.customStart!
    } else if (!b.enabled) {
      appliesFrom = today // 끄면 진행 중 기간은 판정하지 않음
    } else {
      // 켜진 상태에서 내용 변경: 이번 기간은 기존 규칙, 다음 기간부터
      const per = periodFor(today, cur)
      appliesFrom = per ? addDays(per.end, 1) : today
    }
    await upsert(appliesFrom)
    await logChange(tx, { familyId: g.familyId, type: 'BONUS', summary: `보너스 규칙을 저장함(${b.enabled ? '사용' : '끔'}, ${appliesFrom}부터)`, after: { ...b, appliesFrom }, actor: { type: 'GUARDIAN', id: g.id, name: g.displayName } })
    return ok({ ...(await view(tx, g.familyId, today)), appliesFrom })
  })
})
