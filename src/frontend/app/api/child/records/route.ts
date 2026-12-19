// API-067 아이 내 기록: 표시 대상 유형만, 회수된 적립은 숨김 (F-038, 6.5)
import { api, ok } from '@/lib/server/http'
import { db } from '@/lib/server/db'
import { decodeCursor, encodeCursor, exSelect, pageLimit, serializeExchange } from '@/lib/server/serialize'
import { getSummary } from '@/lib/server/points'
import { kstIso, todayKst } from '@/lib/server/time'
import { streakInfo } from '@/lib/server/stats'

function textOf(r: Record<string, any>): string {
  switch (r.type) {
    case 'HW_EARN': return `${r.hwTitle ?? '숙제'} 끝!`
    case 'BONUS': return '숙제를 많이 해서 받은 선물 별!'
    case 'EXCHANGE': return `${r.rewardName ?? '선물'}으로 바꿨어`
    case 'EXCHANGE_REFUND': return `${r.rewardName ?? '선물'}: 별이 돌아왔어`
    default: return r.reason ?? '별을 받았어!'
  }
}

export const GET = api('kid', async (c) => {
  const q = db()
  const kid = c.kid!
  const cur = decodeCursor(c.query.get('cursor'))
  const limit = pageLimit(c.query.get('limit'))
  const rows = await q`
    with v as (
      select l.*, l.created_at::text as ts, h.title as hw_title, e.reward_name,
        (select coalesce(sum(case x.type when 'HW_EARN' then x.requested when 'HW_REVOKE' then -x.requested else 0 end), 0)
           from point_ledger x where x.homework_id = l.homework_id) as hw_net,
        (select coalesce(sum(case x.type when 'BONUS' then x.requested when 'BONUS_REVOKE' then -x.requested else 0 end), 0)
           from point_ledger x where x.bonus_period_id = l.bonus_period_id) as bonus_net,
        -- 되돌렸다가 다시 체크한 숙제는 마지막 한 번만 보여 준다
        (l.type = 'HW_EARN' and exists (select 1 from point_ledger x where x.homework_id = l.homework_id and x.type = 'HW_EARN'
           and (x.created_at, x.id) > (l.created_at, l.id))) as redone
      from point_ledger l
      left join homeworks h on h.id = l.homework_id
      left join exchanges e on e.id = l.exchange_id
      where l.child_id = ${kid.childId}
        and l.type in ('HW_EARN', 'BONUS', 'EXCHANGE', 'EXCHANGE_REFUND', 'ADJUST_PLUS')
        and (l.type <> 'ADJUST_PLUS' or l.show_to_child)
    )
    select * from v
    where (type <> 'HW_EARN' or (hw_net > 0 and not redone)) and (type <> 'BONUS' or bonus_net > 0)
      ${cur ? q`and (created_at, id) < (${cur.ts}::timestamptz, ${cur.id}::uuid)` : q``}
    order by created_at desc, id desc limit ${limit + 1}`
  const page = rows.slice(0, limit)
  const exchanges = await q`${exSelect(q)} where e.child_id = ${kid.childId} order by e.requested_at desc limit 10`
  const streak = await streakInfo(q, kid.childId, todayKst())
  return ok({
    streakDays: streak.current,
    stars: await getSummary(q, kid.childId, true),
    history: page.map((r) => ({
      type: r.type, text: textOf(r),
      stars: r.type === 'EXCHANGE' ? -r.requested : r.requested,
      createdAt: kstIso(r.createdAt),
    })),
    exchanges: exchanges.map(serializeExchange),
    nextCursor: rows.length > limit ? encodeCursor(page[page.length - 1].ts, page[page.length - 1].id) : null,
  })
})
