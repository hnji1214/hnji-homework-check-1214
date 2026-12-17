// 연속 달성·리포트 집계 (F-021, F-037~F-039). 별도 집계 테이블 없이 homeworks를 매 요청 집계
import type { Q } from './db'
import { addDays, mondayOf } from './time'

const round1 = (n: number) => Math.round(n * 10) / 10

/** 그날 마감 숙제(제외 제외)를 모두 완료한 날이 이어진 수. 숙제 없는 날은 건너뛴다. 오늘이 아직 미완료면 어제부터 센다 */
export async function streakInfo(q: Q, childId: string, today: string): Promise<{ current: number; best: number }> {
  const rows = await q`
    select due_date, bool_and(status = 'DONE') as all_done
    from homeworks
    where child_id = ${childId} and deleted_at is null and status <> 'EXCLUDED' and due_date <= ${today}
    group by due_date order by due_date asc`
  let best = 0
  let run = 0
  for (const r of rows) {
    if (r.allDone) { run++; if (run > best) best = run } else run = 0
  }
  let current = 0
  for (let i = rows.length - 1; i >= 0; i--) {
    const r = rows[i]
    if (r.allDone) current++
    else if (r.dueDate === today && i === rows.length - 1) continue // 오늘 진행 중이면 끊지 않음
    else break
  }
  return { current, best }
}

export async function rangeSummary(q: Q, childId: string, from: string, to: string) {
  const [s] = await q`
    select count(*)::int as total, count(*) filter (where status = 'DONE')::int as done,
           count(*) filter (where status = 'EXCLUDED')::int as excluded
    from homeworks where child_id = ${childId} and deleted_at is null and due_date between ${from} and ${to}`
  const denom = s.total - s.excluded
  return { total: s.total, done: s.done, excluded: s.excluded, rate: denom > 0 ? round1((s.done / denom) * 100) : null }
}

/** 최근 8주 완수율 추이 (조회 기간과 무관) */
export async function weeklyTrend(q: Q, childId: string, today: string) {
  const thisMonday = mondayOf(today)
  const first = addDays(thisMonday, -7 * 7)
  const rows = await q`
    select (date_trunc('week', due_date::timestamp))::date as week_start,
           count(*) filter (where status = 'DONE')::int as done,
           count(*) filter (where status <> 'EXCLUDED')::int as counted
    from homeworks
    where child_id = ${childId} and deleted_at is null and due_date between ${first} and ${addDays(thisMonday, 6)}
    group by 1`
  const map = new Map(rows.map((r) => [r.weekStart as string, r]))
  const out: { weekStart: string; rate: number | null }[] = []
  for (let i = 0; i < 8; i++) {
    const ws = addDays(first, i * 7)
    const r = map.get(ws)
    out.push({ weekStart: ws, rate: r && r.counted > 0 ? round1((r.done / r.counted) * 100) : null })
  }
  return out
}
