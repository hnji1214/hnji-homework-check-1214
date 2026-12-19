// 숙제 자동 등록 업무 규칙: 후보 저장 → 승인/거절 → 숙제 등록. 승인 전 후보는 homeworks 에 들어가지 않는다
import type { Q, Row } from './db'
import { AppError } from '../shared/errors'
import { trunc } from '../shared/korean'
import { logChange, type Actor } from './audit'
import { checkedStart } from './homework'
import type { FoundHomework } from './extract'
import { addDays, diffDays, isValidDate, kstIso, todayKst } from './time'

export const SOURCES = ['TEXT', 'PHOTO', 'VOICE'] as const
export type Source = (typeof SOURCES)[number]
export type Mode = 'AUTO' | 'ASK' | 'OFF'
export const MAX_FOUND = 30

export async function intakeModes(q: Q, familyId: string): Promise<Record<Source, Mode>> {
  const rows = await q`select source, mode from intake_settings where family_id = ${familyId}`
  return { TEXT: 'ASK', PHOTO: 'ASK', VOICE: 'ASK', ...Object.fromEntries(rows.map((r) => [r.source, r.mode])) }
}

/** 후보 + 과목 + 등록된 숙제의 지금 상태. duplicate: 같은 날 같은 이름의 숙제가 이미 있음 */
export const draftSelect = (q: Q) => q`
  select d.*, d.created_at::text as ts, s.name as subject_name, s.icon as subject_icon, s.color as subject_color,
         cg.display_name as created_by_name, dg.display_name as decided_by_name,
         h.status as hw_status, h.deleted_at as hw_deleted_at,
         exists (select 1 from homeworks x where x.child_id = d.child_id and x.deleted_at is null
                   and x.id is distinct from d.homework_id and x.due_date = d.due_date and x.title = d.title) as duplicate
  from homework_drafts d
  join subjects s on s.id = d.subject_id
  left join homeworks h on h.id = d.homework_id
  left join guardians cg on cg.id = d.created_by_guardian_id
  left join guardians dg on dg.id = d.decided_by_guardian_id`

export function serializeDraft(r: Row) {
  return {
    id: r.id, intakeId: r.intakeId, source: r.source,
    subject: { id: r.subjectId, name: r.subjectName, icon: r.subjectIcon, color: r.subjectColor },
    title: r.title, amount: r.amount, startDate: r.startDate ?? null, dueDate: r.dueDate, points: r.points,
    dateGuessed: r.dateGuessed, duplicate: r.duplicate, quote: r.quote,
    status: r.status, autoApproved: r.autoApproved, edited: r.edited,
    createdBy: r.createdByName ?? null, createdAt: kstIso(r.createdAt),
    decidedBy: r.decidedByName ?? null, decidedAt: kstIso(r.decidedAt),
    homework: r.homeworkId ? { id: r.homeworkId, deleted: !!r.hwDeletedAt, done: r.hwStatus === 'DONE' } : null,
  }
}

/** AI가 돌려준 값을 DB 규칙에 맞춘다. 날짜가 없거나 이상하면 오늘로 채우고 표시를 남긴다 */
export function normalizeFound(f: FoundHomework, subjects: Row[], today: string) {
  const title = trunc(f.title.trim(), 30)
  if (!title) return null
  const near = (d: string | null) => (d && isValidDate(d) && Math.abs(diffDays(d, today)) <= 366 ? d : null)
  const due = near(f.dueDate)
  const start = near(f.startDate)
  const subject = subjects.find((s) => s.name === f.subject.trim()) ?? subjects.find((s) => s.color === 'etc') ?? subjects[0]
  return {
    subjectId: subject.id as string, title, amount: f.amount?.trim() ? trunc(f.amount.trim(), 30) : null,
    dueDate: due ?? today, startDate: due && start && start < due && due <= addDays(start, 92) ? start : null,
    dateGuessed: !due, quote: f.quote.trim() ? trunc(f.quote.trim(), 120) : null,
  }
}

export type DraftEdit = { subjectId?: string; title: string; amount?: string | null; startDate?: string | null; dueDate: string; points: number }

/** 대기 중인 후보를 잠그고 가져온다. 다른 보호자가 먼저 처리했으면 ALREADY_PROCESSED */
async function lockPending(q: Q, familyId: string, id: string): Promise<Row> {
  const [d] = await q`select * from homework_drafts where id = ${id} and family_id = ${familyId} for update`
  if (!d) throw new AppError('NOT_FOUND')
  if (d.status !== 'PENDING') throw new AppError('ALREADY_PROCESSED')
  return d
}

/** 승인: 후보를 숙제로 등록한다. auto=true 면 보호자가 미리 허용한 자동 등록 */
export async function approveDraft(q: Q, p: { familyId: string; id: string; edit?: DraftEdit; actor: Actor; auto?: boolean }): Promise<string> {
  const d = await lockPending(q, p.familyId, p.id)
  const v = { subjectId: p.edit?.subjectId ?? d.subjectId, title: p.edit?.title ?? d.title, amount: p.edit ? p.edit.amount || null : d.amount, points: p.edit?.points ?? d.points, dueDate: p.edit?.dueDate ?? d.dueDate }
  const start = checkedStart(p.edit ? p.edit.startDate : d.startDate, v.dueDate)
  const today = todayKst()
  if (v.dueDate < today) throw new AppError('VALIDATION_ERROR', { fields: { dueDate: `'${v.title}'은(는) 날짜가 지났어요. 수정에서 날짜를 바꿔 주세요.` } })
  if (diffDays(v.dueDate, today) > 366) throw new AppError('VALIDATION_ERROR', { fields: { dueDate: '1년 안의 날짜를 골라 주세요.' } })
  if (p.edit?.subjectId) {
    const [s] = await q`select 1 as x from subjects where id = ${p.edit.subjectId} and family_id = ${p.familyId}`
    if (!s) throw new AppError('NOT_FOUND', { message: '과목을 찾을 수 없습니다.' })
  }
  const [h] = await q`
    insert into homeworks (family_id, child_id, subject_id, title, amount, start_date, due_date, points, created_by_guardian_id)
    values (${p.familyId}, ${d.childId}, ${v.subjectId}, ${v.title}, ${v.amount}, ${start}, ${v.dueDate}, ${v.points}, ${p.actor.id ?? null})
    returning id`
  await q`
    update homework_drafts set status = 'APPROVED', homework_id = ${h.id}, auto_approved = ${!!p.auto}, edited = ${!!p.edit},
      subject_id = ${v.subjectId}, title = ${v.title}, amount = ${v.amount}, start_date = ${start}, due_date = ${v.dueDate}, points = ${v.points},
      decided_by_guardian_id = ${p.auto ? null : p.actor.id ?? null}, decided_at = now()
    where id = ${d.id}`
  await logChange(q, {
    familyId: p.familyId, type: 'HOMEWORK', targetId: h.id, summary: `${v.title}을(를) ${v.dueDate} 숙제로 ${p.auto ? '자동 등록함' : '승인해 등록함'}`,
    before: p.edit ? { title: d.title, startDate: d.startDate, dueDate: d.dueDate } : undefined,
    after: { action: p.auto ? 'AUTO_INTAKE' : 'APPROVE_INTAKE', source: d.source, startDate: start, dueDate: v.dueDate, points: v.points },
    actor: p.auto ? { type: 'SYSTEM', name: '자동 등록' } : p.actor,
  })
  return h.id
}

export async function rejectDraft(q: Q, p: { familyId: string; id: string; guardianId: string }): Promise<void> {
  const d = await lockPending(q, p.familyId, p.id)
  await q`update homework_drafts set status = 'REJECTED', decided_by_guardian_id = ${p.guardianId}, decided_at = now() where id = ${d.id}`
}
