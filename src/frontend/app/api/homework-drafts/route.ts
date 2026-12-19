// 숙제 자동 등록: GET 승인 대기 목록·이력 / POST 글·사진·말에서 숙제 찾기
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { api, ok } from '@/lib/server/http'
import { db, transaction } from '@/lib/server/db'
import { AppError } from '@/lib/shared/errors'
import { primaryChild } from '@/lib/server/family-util'
import { aiReady, extractHomeworks } from '@/lib/server/extract'
import { MAX_FOUND, approveDraft, draftSelect, intakeModes, normalizeFound, serializeDraft } from '@/lib/server/drafts'
import { decodeCursor, encodeCursor, pageLimit } from '@/lib/server/serialize'
import { assertNotLimited, hit } from '@/lib/server/rate-limit'
import { todayKst } from '@/lib/server/time'

export const maxDuration = 60

export const GET = api('guardian', async (c) => {
  const q = db()
  if (c.query.get('view') !== 'history') {
    const rows = await q`${draftSelect(q)} where d.family_id = ${c.familyId} and d.status = 'PENDING' order by d.created_at desc, d.due_date, d.id`
    return ok({ items: rows.map(serializeDraft), modes: await intakeModes(q, c.familyId), ready: aiReady() })
  }
  const cur = decodeCursor(c.query.get('cursor'))
  const limit = pageLimit(c.query.get('limit'))
  const rows = await q`
    ${draftSelect(q)} where d.family_id = ${c.familyId}
      ${cur ? q`and (d.created_at, d.id) < (${cur.ts}::timestamptz, ${cur.id}::uuid)` : q``}
    order by d.created_at desc, d.id desc limit ${limit + 1}`
  const page = rows.slice(0, limit)
  const last = page[page.length - 1]
  return ok({ items: page.map(serializeDraft), nextCursor: rows.length > limit ? encodeCursor(last.ts, last.id) : null })
})

const text = z.string({ required_error: '내용을 넣어 주세요.' }).trim().min(2, '내용을 넣어 주세요.').max(5000, '글이 너무 길어요. 숙제가 있는 부분만 넣어 주세요. (5,000자까지)')
const schema = z.discriminatedUnion('source', [
  z.object({ source: z.literal('TEXT'), text }),
  z.object({ source: z.literal('VOICE'), text }),
  z.object({ source: z.literal('PHOTO'), mediaType: z.literal('image/jpeg'), data: z.string().min(100, '사진을 읽지 못했어요.').regex(/^\/9j\/[A-Za-z0-9+/]+=*$/, '사진을 읽지 못했어요.') }),
])

export const POST = api('guardian', async (c) => {
  const b = await c.parse(schema, 4 * 1024 * 1024) // 사진은 화면에서 줄여 보낸다 (Vercel 요청 한도 4.5MB)
  const g = c.guardian!
  const q = db()
  const modes = await intakeModes(q, g.familyId)
  if (modes[b.source] === 'OFF') throw new AppError('INVALID_STATE', { message: '꺼 둔 방법이에요. 자동 등록 설정에서 켜 주세요.' })
  const child = await primaryChild(q, g.familyId)
  const subjects = await q`select id, name, color from subjects where family_id = ${g.familyId} and hidden = false order by sort_order, created_at`
  if (!subjects.length) throw new AppError('INVALID_STATE', { message: '보이는 과목이 없어요. 과목 관리에서 하나 이상 켜 주세요.' })
  if (!aiReady()) await extractHomeworks(b, '', []) // 연결 안 됨 안내 (횟수 제한에 세지 않는다)
  // AI 사용료가 걷잡을 수 없이 늘지 않도록 가족당 10분 20회, 하루 60회로 막는다
  await assertNotLimited('INTAKE', g.familyId, 20, q)
  await assertNotLimited('INTAKE', g.familyId, 60, q, 1440)
  await hit('INTAKE', g.familyId, q)

  const today = todayKst()
  const found = await extractHomeworks(b, today, subjects.map((s) => s.name))
  const list = found.slice(0, MAX_FOUND).map((f) => normalizeFound(f, subjects, today)).filter((x) => x !== null)
  if (!list.length) return ok({ found: 0, registered: 0 })

  const registered = await transaction(async (tx) => {
    const intakeId = randomUUID()
    // AI가 읽는 사이 설정을 바꿨을 수 있으니 저장 직전에 다시 확인한다
    const auto = (await intakeModes(tx, g.familyId))[b.source] === 'AUTO'
    let n = 0
    for (const d of list) {
      const [row] = await tx`
        insert into homework_drafts (family_id, child_id, intake_id, source, subject_id, title, amount, start_date, due_date, date_guessed, quote, created_by_guardian_id)
        values (${g.familyId}, ${child.id}, ${intakeId}, ${b.source}, ${d.subjectId}, ${d.title}, ${d.amount}, ${d.startDate}, ${d.dueDate}, ${d.dateGuessed}, ${d.quote}, ${g.id})
        returning id`
      if (!auto || d.dateGuessed || d.dueDate < today) continue
      const [same] = await tx`select 1 as x from homeworks where child_id = ${child.id} and deleted_at is null and due_date = ${d.dueDate} and title = ${d.title} limit 1`
      if (same) continue // 날짜가 불확실하거나 겹치는 것은 자동 등록을 허용했어도 물어본다
      await approveDraft(tx, { familyId: g.familyId, id: row.id, auto: true, actor: { type: 'GUARDIAN', id: g.id, name: g.displayName } })
      n++
    }
    return n
  })
  return ok({ found: list.length, registered }, 201)
})
