// API-040 아이 오늘의 숙제 (홈 요약 포함)
import { api, ok } from '@/lib/server/http'
import { db } from '@/lib/server/db'
import { getSummary } from '@/lib/server/points'
import { bonusProgress } from '@/lib/server/bonus'
import { hwSelect } from '@/lib/server/serialize'
import { addDays, isoWeekday, kstIso, mondayOf, todayKst } from '@/lib/server/time'
import { greeting } from '@/lib/server/kid-text'
import { streakInfo } from '@/lib/server/stats'
import { weekStates } from '@/lib/server/week'

export const GET = api('kid', async (c) => {
  const q = db()
  const kid = c.kid!
  const today = todayKst()
  const rows = await q`
    ${hwSelect(q)}
    where h.child_id = ${kid.childId} and h.deleted_at is null and h.status <> 'EXCLUDED'
      and h.due_date between ${today} and ${addDays(today, 7)}
    order by (h.status = 'DONE'), h.sort_order, h.created_at`
  const todayRows = rows.filter((h) => h.dueDate === today)
  // 보호자가 남긴 한마디: 가장 최근 체크 변경 이력의 messageToChild
  const msgs = todayRows.length ? await q`
    select distinct on (target_id) target_id, after_data->>'messageToChild' as msg
    from change_logs where family_id = ${kid.familyId} and type = 'CHECK' and actor_type = 'GUARDIAN'
      and target_id = any(${todayRows.map((h) => h.id)}::uuid[])
    order by target_id, created_at desc` : []
  const msgMap = new Map(msgs.map((m) => [m.targetId as string, m.msg as string | null]))
  const remaining = todayRows.filter((h) => h.status !== 'DONE').length
  const cheers = await q`
    select ch.message, ch.author_name, ch.created_at, hw.title as hw_title from cheers ch
    left join homeworks hw on hw.id = ch.homework_id
    where ch.child_id = ${kid.childId} order by ch.created_at desc limit 12`
  const [mood] = await q`select mood, memo from child_moods where child_id = ${kid.childId} and mood_date = ${today}`
  const [unread] = await q`select count(*)::int as n from notifications where child_id = ${kid.childId} and read_at is null`
  const streak = await streakInfo(q, kid.childId, today)
  return ok({
    child: { id: kid.childId, name: kid.name, avatar: kid.avatar },
    date: today,
    greeting: greeting(todayRows.length, remaining),
    today: todayRows.map((h) => ({
      id: h.id, subject: { name: h.subjectName, icon: h.subjectIcon, color: h.subjectColor },
      title: h.title, amount: h.amount, points: h.points, done: h.status === 'DONE', canCheck: true,
      fromYesterday: h.movedFrom === addDays(today, -1), sortOrder: h.sortOrder, messageFromGuardian: msgMap.get(h.id) ?? null,
    })),
    upcoming: rows.filter((h) => h.dueDate > today).slice(0, 20).map((h) => ({ id: h.id, subject: { name: h.subjectName, icon: h.subjectIcon, color: h.subjectColor }, title: h.title, amount: h.amount, points: h.points, dueDate: h.dueDate, done: h.status === 'DONE', canCheck: true })),
    remaining,
    allDone: todayRows.length > 0 && remaining === 0,
    stars: await getSummary(q, kid.childId, true),
    bonus: await bonusProgress(q, kid.familyId, kid.childId, today),
    todayMood: mood ? { mood: mood.mood, memo: mood.memo } : null,
    recentCheers: cheers.map((x) => ({ message: x.message, authorName: x.authorName, homeworkTitle: x.hwTitle ?? null, createdAt: kstIso(x.createdAt) })),
    showWeeklyReviewCard: isoWeekday(today) >= 5,
    week: await weekStates(q, kid.childId, mondayOf(today)),
    streakDays: streak.current,
    unreadNews: unread.n,
  })
})
