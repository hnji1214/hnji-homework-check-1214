// API-039 보호자 홈 요약 (한 번에 조회, NFR-001)
import { api, ok } from '@/lib/server/http'
import { db } from '@/lib/server/db'
import { getSummary } from '@/lib/server/points'
import { bonusProgress } from '@/lib/server/bonus'
import { activeOn, exSelect, hwSelect, serializeExchange, serializeHomework } from '@/lib/server/serialize'
import { maybeChild } from '@/lib/server/family-util'
import { kstIso, todayKst } from '@/lib/server/time'

export const GET = api('guardian', async (c) => {
  const q = db()
  const g = c.guardian!
  const today = todayKst()
  const child = await maybeChild(q, g.familyId)
  const hws = await q`
    ${hwSelect(q)} where h.family_id = ${g.familyId} and h.deleted_at is null and ${activeOn(q, today)}
    order by h.due_date, h.sort_order, h.created_at`
  const pending = await q`${exSelect(q)} where e.family_id = ${g.familyId} and e.status = 'REQUESTED' order by e.requested_at`
  const [appr] = await q`select count(*)::int as n from exchanges where family_id = ${g.familyId} and status = 'APPROVED'`
  const [jd] = await q`
    select bp.id, bp.result, bp.paid_points, bp.bonus_points,
           exists (select 1 from notifications n where n.guardian_id = ${g.id} and n.dedupe_key = 'BONUS_RESULT:' || bp.id::text and n.read_at is null) as unseen
    from bonus_periods bp
    where bp.family_id = ${g.familyId} and bp.result in ('ACHIEVED', 'NOT_ACHIEVED') and bp.judged_at > now() - interval '7 days'
    order by bp.judged_at desc limit 1`
  const [mood] = child ? await q`select mood, memo, updated_at from child_moods where child_id = ${child.id} and mood_date = ${today}` : []
  const [unread] = await q`select count(*)::int as n from notifications where guardian_id = ${g.id} and read_at is null`
  const [facts] = await q`
    select (select count(*) from homeworks where family_id = ${g.familyId} and deleted_at is null)::int as hw,
           (select count(*) from guardians where family_id = ${g.familyId})::int as guardians,
           (select count(*) from child_devices where family_id = ${g.familyId} and revoked_at is null and expires_at > now())::int as devices`
  const tips: string[] = []
  if (!child) tips.push('ADD_CHILD')
  if (facts.hw === 0) tips.push('ADD_FIRST_HOMEWORK')
  if (g.isOwner && facts.guardians < 2) tips.push('INVITE_GUARDIAN')
  if (facts.devices === 0) tips.push('LINK_DEVICE')
  return ok({
    today: {
      date: today, total: hws.filter((h) => h.status !== 'EXCLUDED').length, done: hws.filter((h) => h.status === 'DONE').length,
      homeworks: hws.map(serializeHomework),
    },
    points: child ? await getSummary(q, child.id) : null,
    bonus: child ? await bonusProgress(q, g.familyId, child.id, today) : { enabled: false },
    pendingExchanges: pending.map(serializeExchange),
    approvedNotDelivered: appr.n,
    recentJudgement: jd ? { periodId: jd.id, result: jd.result, bonusPoints: jd.paidPoints || jd.bonusPoints, unseen: jd.unseen } : null,
    todayMood: mood ? { mood: mood.mood, memo: mood.memo, updatedAt: kstIso(mood.updatedAt) } : null,
    unreadNotifications: unread.n,
    onboardingTips: tips,
  })
})
