// 아이 오늘의 기분: 조회 / 등록(하루 1건, 다시 고르면 덮어씀)
import { z } from 'zod'
import { api, ok } from '@/lib/server/http'
import { db } from '@/lib/server/db'
import { kstIso, todayKst } from '@/lib/server/time'
import { MOOD_KEYS } from '@/lib/shared/moods'

const schema = z.object({
  mood: z.enum(MOOD_KEYS, { errorMap: () => ({ message: '기분을 골라 주세요.' }) }),
  memo: z.string().trim().max(100, '100자 이하로 써 주세요.').nullish(),
})

export const GET = api('kid', async (c) => {
  const kid = c.kid!
  const [m] = await db()`select mood, memo, updated_at from child_moods where child_id = ${kid.childId} and mood_date = ${todayKst()}`
  return ok({ mood: m ? { mood: m.mood, memo: m.memo, updatedAt: kstIso(m.updatedAt) } : null })
})

export const PUT = api('kid', async (c) => {
  const b = await c.parse(schema)
  const kid = c.kid!
  const memo = b.memo?.trim() ? b.memo.trim() : null
  const [m] = await db()`
    insert into child_moods (family_id, child_id, mood_date, mood, memo)
    values (${kid.familyId}, ${kid.childId}, ${todayKst()}, ${b.mood}, ${memo})
    on conflict (child_id, mood_date) do update set mood = excluded.mood, memo = excluded.memo
    returning mood, memo, updated_at`
  return ok({ mood: { mood: m.mood, memo: m.memo, updatedAt: kstIso(m.updatedAt) } })
})
