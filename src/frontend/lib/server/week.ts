// 주(월~일) 날짜별 완료 상태: 아이 화면의 별 표시용. 숙제 없음/하나도 안 함 = empty, 일부 = half, 모두 = full
import type { Q } from './db'
import { addDays } from './time'

export type DayState = 'full' | 'half' | 'empty'

export async function weekStates(q: Q, childId: string, weekStart: string): Promise<{ date: string; state: DayState }[]> {
  const rows = await q`
    select due_date, count(*)::int as total, count(*) filter (where status = 'DONE')::int as done
    from homeworks
    where child_id = ${childId} and deleted_at is null and status <> 'EXCLUDED'
      and due_date between ${weekStart} and ${addDays(weekStart, 6)}
    group by due_date`
  const map = new Map(rows.map((r) => [r.dueDate as string, r]))
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(weekStart, i)
    const r = map.get(date)
    const state: DayState = !r || r.done === 0 ? 'empty' : r.done === r.total ? 'full' : 'half'
    return { date, state }
  })
}
