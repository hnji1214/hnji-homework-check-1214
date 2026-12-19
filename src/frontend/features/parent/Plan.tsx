"use client"
import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, CalendarArrowDown, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Copy, Heart, MoreHorizontal, Plus, Repeat2, X } from 'lucide-react'
import { useApp } from '../store'
import { errText, http } from '@/lib/client/api'
import {
  SUBJECTS,
  SUBJECT_ORDER,
  TODAY,
  WEEK,
  addDays,
  dayNum,
  iso,
  longDate,
  md,
  onDay,
  parse,
  wd,
  untilText,
  type Homework,
  type SubjectKey,
} from '../data'
import { Raw, Sheet, StarShape, SubjectIcon, cx } from '../shared/ui'
import { Btn, Card, Chip, Label, PHeader, Segmented, Stepper, FieldError, inputCls, inputErrCls, overText, type PCtx } from './pui'
import { useDialog } from './Dialog'
import { ActionSheet, CheckEditSheet } from './sheets'

/* ---------- 칭찬 수정 / 삭제 (작성자만) ---------- */
function CheerActions({ id, text }: { id: string; text: string }) {
  const app = useApp()
  const dialog = useDialog()
  return (
    <span className="ml-auto flex shrink-0 gap-2">
      <button
        className="t-caption min-h-8 font-semibold text-sky-700"
        onClick={async () => {
          const m = await dialog.prompt({ title: '칭찬을 고쳐 주세요', initial: text, max: 100, required: true, okLabel: '저장' })
          if (m && m !== text && (await app.editCheer(id, m))) app.say('칭찬을 고쳤어요')
        }}
      >
        수정
      </button>
      <button
        className="t-caption min-h-8 font-semibold text-gray-600"
        onClick={async () => {
          if ((await dialog.confirm({ title: '칭찬을 지울까요?', body: '아이 화면에서도 사라져요.', okLabel: '삭제', danger: true })) && (await app.deleteCheer(id))) app.say('칭찬을 지웠어요')
        }}
      >
        삭제
      </button>
    </span>
  )
}

/* ---------- 숙제 삭제: 확인 창을 거쳐 지우고, 지웠으면 true ---------- */
function useDeleteHomework() {
  const app = useApp()
  const dialog = useDialog()
  return async (h: Homework, following: boolean): Promise<boolean> => {
    const sure = await dialog.confirm({
      title: following ? `'${h.title}' 숙제를 이 날부터 모두 삭제할까요?` : `'${h.title}' 숙제를 삭제할까요?`,
      body: following ? '완료한 숙제는 남아요. 되돌릴 수 없어요.' : h.done ? '받은 별도 함께 회수돼요. 되돌릴 수 없어요.' : '아이 화면에서도 사라지고 되돌릴 수 없어요.',
      okLabel: '삭제',
      danger: true,
    })
    if (!sure) return false
    return h.seriesId && following ? app.deleteSeriesFollowing(h.seriesId, h.date) : app.deleteHomework(h.id)
  }
}

const deleteItems = (h: Homework, remove: (h: Homework, following: boolean) => Promise<void>) => [
  { label: h.seriesId ? '이 날만 삭제' : '숙제 삭제', danger: true, onClick: () => void remove(h, false) },
  ...(h.seriesId ? [{ label: '이 날부터 모두 삭제', danger: true, onClick: () => void remove(h, true) }] : []),
]

/** 기간 숙제의 날짜 오류 */
const periodErr = (start: string, end: string) =>
  end <= start ? '끝나는 날은 시작하는 날보다 뒤여야 해요' : end > addDays(start, 92) ? `최대 3개월이에요. ${md(addDays(start, 92))}까지 고를 수 있어요` : ''
const periodText = (h: Homework) => `${md(h.start!)}~${h.start!.slice(0, 7) === h.date.slice(0, 7) ? `${dayNum(h.date)}일` : md(h.date)}`

/* ---------- 숙제 수정 / 이력 ---------- */
function EditHomeworkSheet({ h, onClose, onDone }: { h: Homework | null; onClose: () => void; onDone: (msg: string) => void }) {
  const app = useApp()
  const removeHomework = useDeleteHomework()
  const [subject, setSubject] = useState<SubjectKey>('etc')
  const [title, setTitle] = useState('')
  const [amount, setAmount] = useState('')
  const [start, setStart] = useState('') // 비어 있으면 하루 숙제
  const [date, setDate] = useState(TODAY)
  const [stars, setStars] = useState(1)
  const [busy, setBusy] = useState(false)
  const [scope, setScope] = useState<'ONE' | 'FOLLOWING'>('ONE')
  useEffect(() => {
    if (!h) return
    setScope('ONE')
    setSubject(h.subject)
    setTitle(h.title)
    setAmount(h.amount ?? '')
    setStart(h.start ?? '')
    setDate(h.date)
    setStars(h.stars)
  }, [h])
  const locked = !!h && (h.done || !!h.excluded)
  const titleErr = title.trim() ? overText(title, 30) : '숙제 이름을 적어 주세요'
  const amountErr = overText(amount, 30)
  const dateErr = start ? periodErr(start, date) : ''
  return (
    <Sheet
      open={!!h}
      onClose={onClose}
      title="숙제 수정"
      footer={
        <div className="flex gap-2">
          <Btn
            variant="subtle"
            size="lg"
            className="flex-1 text-danger-text"
            disabled={busy}
            onClick={async () => {
              if (!h) return
              setBusy(true)
              const ok = await removeHomework(h, !!h.seriesId && scope === 'FOLLOWING')
              setBusy(false)
              if (ok) onDone('숙제를 삭제했어요')
            }}
          >
            삭제
          </Btn>
          <Btn
            size="lg"
            className="flex-[2]"
            disabled={!!titleErr || !!amountErr || !!dateErr || busy}
            onClick={async () => {
              if (!h) return
              setBusy(true)
              const body = { subject, title: title.trim(), amount: amount.trim() || undefined, stars }
              const ok = h.seriesId && scope === 'FOLLOWING' ? await app.editSeriesFollowing(h.seriesId, h.date, body) : await app.editHomework(h.id, { ...body, start: start || undefined, date })
              setBusy(false)
              if (ok) onDone('숙제를 고쳤어요')
            }}
          >
            저장
          </Btn>
        </div>
      }
    >
      <div className="space-y-4">
        {h?.seriesId && (
          <div>
            <Label>반복 숙제예요. 어디까지 바꿀까요?</Label>
            <div className="flex gap-2">
              <Chip selected={scope === 'ONE'} onClick={() => setScope('ONE')}>
                이 날만
              </Chip>
              <Chip selected={scope === 'FOLLOWING'} onClick={() => setScope('FOLLOWING')}>
                이 날 이후 모두
              </Chip>
            </div>
            {scope === 'FOLLOWING' && <p className="t-caption mt-1 text-gray-600">완료한 숙제는 그대로 두고, 아직 안 한 숙제만 바꿔요 (삭제도 같아요)</p>}
          </div>
        )}
        <div>
          <Label>과목</Label>
          <div className="flex flex-wrap gap-2">
            {SUBJECT_ORDER.filter((k) => app.activeSubjects.includes(k) || k === subject).map((k) => (
              <Chip key={k} selected={subject === k} onClick={() => setSubject(k)}>
                {SUBJECTS[k].name}
              </Chip>
            ))}
          </div>
        </div>
        <div>
          <Label>숙제 이름</Label>
          <input value={title} aria-label="숙제 이름" aria-invalid={!!titleErr} onChange={(e) => setTitle(e.target.value)} className={cx(inputCls, titleErr && inputErrCls)} />
          <FieldError>{titleErr}</FieldError>
        </div>
        <div>
          <Label>분량</Label>
          <input value={amount} aria-label="분량" onChange={(e) => setAmount(e.target.value)} className={cx(inputCls, amountErr && inputErrCls)} />
          <FieldError>{amountErr}</FieldError>
        </div>
        <div>
          <Label>{start ? '기간' : '숙제할 날'}</Label>
          {!h?.seriesId && !locked && (
            <div className="mb-2 flex gap-2">
              <Chip
                selected={!start}
                onClick={() => {
                  setStart('')
                  if (start && start >= TODAY) setDate(start)
                }}
              >
                하루
              </Chip>
              <Chip
                selected={!!start}
                onClick={() => {
                  if (start) return
                  setStart(date)
                  setDate(addDays(date, 4))
                }}
              >
                기간
              </Chip>
            </div>
          )}
          <div className="space-y-2">
            {start && <input type="date" aria-label="시작하는 날" value={start} disabled={locked} onChange={(e) => e.target.value && setStart(e.target.value)} className={inputCls} />}
            <input type="date" aria-label={start ? '끝나는 날' : '숙제할 날'} value={date} disabled={locked || scope === 'FOLLOWING'} onChange={(e) => e.target.value && setDate(e.target.value)} className={cx(inputCls, dateErr && inputErrCls)} />
          </div>
          <FieldError>{dateErr}</FieldError>
          {locked && <p className="t-caption mt-1 text-gray-600">완료·제외된 숙제의 날짜는 바꿀 수 없어요</p>}
        </div>
        <div>
          <Label>별 (포인트)</Label>
          <Stepper value={stars} min={1} max={5} onChange={setStars} />
        </div>
      </div>
    </Sheet>
  )
}

type HistoryItem = { id: string; summary: string; actor: { name: string }; createdAt: string }
function HistorySheet({ h, onClose }: { h: Homework | null; onClose: () => void }) {
  const [items, setItems] = useState<HistoryItem[] | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    if (!h) return
    setItems(null)
    setErr('')
    http
      .get<{ items: HistoryItem[] }>(`/api/history?targetId=${h.id}&limit=30`)
      .then((r) => setItems(r.items))
      .catch((e) => setErr(errText(e)))
  }, [h])
  return (
    <Sheet open={!!h} onClose={onClose} title={`${h?.title ?? ''} 변경 이력`}>
      {err && <p className="t-body py-6 text-center text-danger-text">{err}</p>}
      {!err && items === null && <p className="t-body py-6 text-center text-gray-600">불러오는 중이에요</p>}
      {items && items.length === 0 && <p className="t-body py-6 text-center text-gray-600">변경 이력이 없어요</p>}
      <ul className="divide-y divide-gray-200">
        {items?.map((i) => (
          <li key={i.id} className="py-3">
            <p className="t-body text-gray-800">{i.summary}</p>
            <p className="t-caption text-gray-500">
              {i.actor.name} · {i.createdAt.slice(5, 10).replace('-', '/')} {i.createdAt.slice(11, 16)}
            </p>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}


/** 몇 번 미뤄졌는지 (보호자 화면에만) */
function MovedBadge({ n }: { n: number }) {
  return <span className="t-badge shrink-0 rounded-full bg-warn-bg px-2 py-0.5 text-warn-text">{n}번 미뤄짐</span>
}

/** 옮길 수 있는 '못 한 숙제'인지: 오늘이나 지난 날짜의 미완료 숙제. 반복 숙제는 다음 반복분과 겹쳐서 뺀다 */
const canMove = (h: Homework) => !h.done && !h.excluded && !h.repeat && h.date <= TODAY

/* ---------- 못 한 숙제 다른 날로 옮기기 ---------- */
function MoveSheet({ h, onClose, onMoved }: { h: Homework | null; onClose: () => void; onMoved: (toDate: string) => void }) {
  const app = useApp()
  const [pick, setPick] = useState(false)
  const [date, setDate] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    setPick(false)
    setDate('')
  }, [h])
  const tomorrow = addDays(TODAY, 1)
  // 평일이면 이번 토요일, 토요일이면 내일(일요일). 일요일은 남은 주말이 없다
  const dow = parse(TODAY).getDay()
  const weekend = dow === 0 ? null : dow === 6 ? tomorrow : addDays(TODAY, 6 - dow)
  const min = h && h.date < TODAY ? TODAY : tomorrow
  const max = addDays(TODAY, 365)
  const dateErr = !date ? '' : date < min ? `${md(min)}부터 고를 수 있어요` : date > max ? '1년 안의 날짜를 골라 주세요' : ''
  const move = async (to: string) => {
    if (!h || busy) return
    setBusy(true)
    const ok = await app.moveHomework(h.id, to)
    setBusy(false)
    if (ok) onMoved(to)
  }
  const option = 'flex min-h-14 w-full items-center justify-between rounded-[12px] border border-gray-200 px-4 text-left hover:bg-gray-50 disabled:opacity-40'
  return (
    <Sheet open={!!h} onClose={onClose} title="다른 날로 옮기기">
      <p className="t-body mb-4 text-gray-600">
        <b className="font-semibold text-gray-800"><Raw>{h?.title}</Raw></b> · 과목과 별은 그대로 옮겨져요.
      </p>
      <div className="space-y-2">
        <button type="button" className={option} disabled={busy} onClick={() => void move(tomorrow)}>
          <span className="t-strong text-gray-800">내일</span>
          <span className="t-caption text-gray-600">{longDate(tomorrow)}</span>
        </button>
        <button type="button" className={option} disabled={busy || !weekend} onClick={() => weekend && void move(weekend)}>
          <span className="t-strong text-gray-800">이번 주말</span>
          <span className="t-caption text-gray-600">{weekend ? longDate(weekend) : '오늘이 주말 마지막 날이에요'}</span>
        </button>
        <button type="button" className={option} disabled={busy} aria-expanded={pick} onClick={() => setPick(true)}>
          <span className="t-strong text-gray-800">날짜 선택</span>
          <CalendarDays size={20} className="text-gray-500" />
        </button>
        {pick && (
          <div className="anim-fade pt-1">
            <div className="flex gap-2">
              <input type="date" aria-label="옮길 날짜" value={date} min={min} max={max} onChange={(e) => setDate(e.target.value)} className={cx(inputCls, 'flex-1', dateErr && inputErrCls)} />
              <Btn className="h-12" disabled={busy || !date || !!dateErr} onClick={() => void move(date)}>
                옮기기
              </Btn>
            </div>
            <FieldError>{dateErr}</FieldError>
          </div>
        )}
      </div>
    </Sheet>
  )
}

/* ---------- 계획 화면의 하루치 목록: 짜는 일(추가·수정·옮기기·삭제·순서)만 한다. 완료 확인은 체크 확인 화면에서 ---------- */
function PlanRow({ h, onClick }: { h: Homework; onClick?: () => void }) {
  return (
    <button onClick={onClick} disabled={!onClick} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 px-4 py-2.5 text-left enabled:hover:bg-gray-50">
      <span className={cx('shrink-0', (h.done || h.excluded) && 'opacity-40')}>
        <SubjectIcon subject={h.subject} size={32} />
      </span>
      <span className={cx('t-body min-w-0 flex-1 truncate', h.excluded ? 'text-gray-500 line-through decoration-gray-300' : h.done ? 'text-gray-500' : 'text-gray-800')}>
        <Raw>{h.title}</Raw> {h.amount && <span className={h.done ? 'text-gray-500' : 'text-gray-600'}>{h.amount}</span>}
        {h.done && <span className="sr-only"> (다 한 숙제)</span>}
      </span>
      {h.start && <span className="t-badge shrink-0 rounded-full bg-sky-50 px-2 py-0.5 text-sky-700">{periodText(h)}</span>}
      {h.moved && !h.done && <MovedBadge n={h.moved} />}
      {h.repeat && <Repeat2 size={16} className="shrink-0 text-gray-500" aria-label="반복" />}
      {h.excluded ? (
        <span className="t-caption shrink-0 rounded-full bg-gray-100 px-2.5 py-1 font-semibold text-gray-600">제외({h.excluded})</span>
      ) : (
        <span className={cx('t-caption tnum flex shrink-0 items-center gap-1 text-gray-600', h.done && 'opacity-50')} aria-label={`별 ${h.stars}개`}>
          <StarShape size={16} /> {h.stars}
        </span>
      )}
    </button>
  )
}

function PlanDay({ date, title, items, ctx, onMenu }: { date: string; title: string; items: Homework[]; ctx: PCtx; onMenu: (h: Homework) => void }) {
  const { reorderHomework } = useApp()
  const [sorting, setSorting] = useState(false)
  const [saving, setSaving] = useState(false)
  const isToday = date === TODAY
  const checkable = date <= TODAY && items.length > 0
  const singles = items.filter((h) => !h.start) // 기간 숙제는 순서를 정하지 않고 맨 아래에 둔다
  const sortMode = sorting && singles.length > 1
  const reorder = async (id: string, dir: -1 | 1) => {
    setSaving(true)
    await reorderHomework(id, dir)
    setSaving(false)
  }
  const arrow = 'flex h-11 w-11 items-center justify-center rounded-full text-sky-700 hover:bg-gray-100 disabled:opacity-30'
  return (
    <section>
      {/* 오늘·지난 날은 그날의 확인 화면으로, 앞으로 올 날은 숙제 추가로 */}
      <button
        onClick={() => ctx.nav(checkable ? { id: 'checks', date } : { id: 'homework', date })}
        aria-label={`${longDate(date)} ${checkable ? '체크 확인' : '숙제 추가'}`}
        className="mb-1.5 flex min-h-11 w-full items-center gap-2 px-1 text-left"
      >
        <span className={cx('t-strong', isToday ? 'text-sky-700' : 'text-gray-800')}>{title}</span>
        {isToday && <span className="t-badge rounded-full bg-sky-700 px-2 py-0.5 text-white">오늘</span>}
        {items.length > 0 && <span className="t-caption tnum text-gray-600">숙제 {items.length}개</span>}
        {checkable && (
          <span className="t-caption ml-auto flex items-center text-gray-600">
            체크 확인 <ChevronRight size={16} />
          </span>
        )}
      </button>
      <Card className={cx('overflow-hidden p-0', isToday && 'border-sky-400 ring-1 ring-sky-400')}>
        <div className="divide-y divide-gray-200">
          {[...singles, ...items.filter((h) => h.start)].map((h, i) => (
            <div key={h.id} className="flex items-center">
              <PlanRow h={h} onClick={sortMode ? undefined : () => onMenu(h)} />
              {sortMode && !h.start && (
                <span className="flex shrink-0 pr-1">
                  <button disabled={saving || i === 0} onClick={() => void reorder(h.id, -1)} aria-label={`${h.title} 위로 옮기기`} className={arrow}>
                    <ChevronUp size={24} />
                  </button>
                  <button disabled={saving || i === singles.length - 1} onClick={() => void reorder(h.id, 1)} aria-label={`${h.title} 아래로 옮기기`} className={arrow}>
                    <ChevronDown size={24} />
                  </button>
                </span>
              )}
            </div>
          ))}
        </div>
        <div className={cx('flex', items.length > 0 && 'border-t border-gray-200')}>
          {sortMode ? (
            <p className="t-caption flex h-11 flex-1 items-center px-4 text-gray-600">이 순서대로 아이 화면에 보여요</p>
          ) : (
            <button onClick={() => ctx.nav({ id: 'homework', date })} className="t-caption flex h-11 flex-1 items-center gap-1.5 px-4 font-semibold text-sky-700 hover:bg-sky-50">
              <Plus size={16} /> 숙제 추가
            </button>
          )}
          {singles.length > 1 && (
            <button onClick={() => setSorting((v) => !v)} className="t-caption h-11 shrink-0 px-4 font-semibold text-sky-700 hover:bg-sky-50">
              {sortMode ? '순서 다 정했어요' : '순서 바꾸기'}
            </button>
          )}
        </div>
      </Card>
    </section>
  )
}

/* ---------- SCR-004 계획 캘린더 ---------- */
export function Calendar({ ctx }: { ctx: PCtx }) {
  const app = useApp()
  const [view, setViewState] = useState<'week' | 'month'>(() => (localStorage.getItem('hw_view') === 'month' ? 'month' : 'week'))
  const setView = (v: 'week' | 'month') => {
    setViewState(v)
    localStorage.setItem('hw_view', v)
  }
  const [offset, setOffset] = useState(0)
  const [selected, setSelected] = useState(TODAY)
  const [copyOpen, setCopyOpen] = useState(false)
  const [menu, setMenu] = useState<Homework | null>(null)
  const [editHw, setEditHw] = useState<Homework | null>(null)
  const [move, setMove] = useState<Homework | null>(null)
  const removeHomework = useDeleteHomework()
  const remove = async (h: Homework, following: boolean) => {
    if (await removeHomework(h, following)) ctx.toast('숙제를 삭제했어요')
  }
  const days = WEEK.map((d) => addDays(d, offset * 7))
  const weekItems = app.homework.filter((h) => !h.start && days.includes(h.date))
  const periods = app.homework.filter((h) => h.start && h.start <= days[6] && h.date >= days[0])
  const { ensureRange } = app
  useEffect(() => {
    void ensureRange(days[0], days[6])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offset])

  return (
    <>
      <PHeader
        title="계획"
        nav={ctx.nav}
        right={
          <div className="w-[132px]">
            <Segmented
              value={view}
              onChange={setView}
              options={[
                { v: 'week', l: '주간' },
                { v: 'month', l: '월간' },
              ]}
            />
          </div>
        }
      />
      <div className="no-scrollbar relative flex-1 overflow-y-auto">
        {view === 'week' ? (
          <>
            <div className="sticky top-0 z-10 space-y-3 border-b border-gray-200 bg-white px-4 py-3">
              <div className="flex items-center gap-1">
                <button onClick={() => setOffset((o) => o - 1)} className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-gray-100" aria-label="이전 주">
                  <ChevronLeft size={22} />
                </button>
                <span className="t-strong tnum flex-1 text-center text-gray-800">
                  {md(days[0])} ~ {dayNum(days[6])}일
                </span>
                <button onClick={() => setOffset((o) => o + 1)} className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-gray-100" aria-label="다음 주">
                  <ChevronRight size={22} />
                </button>
                <Btn variant="subtle" size="sm" onClick={() => setOffset(0)} disabled={offset === 0} className="disabled:opacity-40">
                  오늘
                </Btn>
              </div>
              <Btn variant="secondary" className="w-full" onClick={() => setCopyOpen(true)}>
                <Copy size={18} /> 지난주 계획 가져오기
              </Btn>
            </div>

            {weekItems.length + periods.length === 0 ? (
              <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
                <CalendarDays size={40} className="text-gray-400" />
                <p className="t-body text-gray-800">
                  이번 주 숙제가 아직 없어요.
                  <br />
                  지난주 계획을 가져올까요?
                </p>
                <div className="flex gap-2">
                  <Btn onClick={() => setCopyOpen(true)}>가져오기</Btn>
                  <Btn variant="subtle" onClick={() => ctx.nav({ id: 'homework', date: days[0] })}>
                    직접 추가
                  </Btn>
                </div>
              </div>
            ) : (
              <div className="space-y-4 px-4 pt-4 pb-28">
                {periods.length > 0 && (
                  <section>
                    <p className="mb-1.5 flex min-h-11 items-center gap-2 px-1">
                      <span className="t-strong text-gray-800">기간 안에 할 숙제</span>
                      <span className="t-caption tnum text-gray-600">숙제 {periods.length}개</span>
                    </p>
                    <Card className="divide-y divide-gray-200 overflow-hidden p-0">
                      {periods.map((h) => (
                        <div key={h.id} className="flex">
                          <PlanRow h={h} onClick={() => setMenu(h)} />
                        </div>
                      ))}
                    </Card>
                  </section>
                )}
                {days.map((d) => (
                  <PlanDay key={d} date={d} title={`${wd(d)} ${dayNum(d)}`} items={weekItems.filter((h) => h.date === d)} ctx={ctx} onMenu={setMenu} />
                ))}
              </div>
            )}
          </>
        ) : (
          <MonthView selected={selected} setSelected={setSelected} ctx={ctx} onMenu={setMenu} />
        )}
      </div>

      <button
        onClick={() => ctx.nav({ id: 'homework', date: view === 'month' ? selected : TODAY })}
        aria-label="숙제 등록"
        className="absolute right-4 bottom-[100px] z-20 flex h-14 w-14 items-center justify-center rounded-full bg-sky-700 text-white shadow-pop transition active:scale-95 hover:bg-sky-800"
      >
        <Plus size={28} />
      </button>

      <ActionSheet
        open={!!menu}
        onClose={() => setMenu(null)}
        title={menu?.title ?? ''}
        items={
          menu
            ? [
                { label: '숙제 수정', onClick: () => setEditHw(menu) },
                ...(canMove(menu)
                  ? [{ label: '다른 날로 옮기기', onClick: () => setMove(menu) }]
                  : !menu.done && !menu.excluded
                    ? [{ label: '날짜 바꾸기', onClick: () => setEditHw(menu) }]
                    : []),
                ...deleteItems(menu, remove),
              ]
            : []
        }
      />
      <EditHomeworkSheet h={editHw} onClose={() => setEditHw(null)} onDone={(m) => { setEditHw(null); ctx.toast(m) }} />
      <MoveSheet h={move} onClose={() => setMove(null)} onMoved={(to) => { setMove(null); ctx.toast(`${longDate(to)}로 옮겼어요`) }} />
      <CopySheet open={copyOpen} onClose={() => setCopyOpen(false)} targetDays={days} ctx={ctx} />
    </>
  )
}

function DayDot({ state }: { state: 'all' | 'some' | 'none' | null }) {
  if (!state) return <span className="h-3 w-3" />
  if (state === 'all') return <span className="h-3 w-3 rounded-full bg-done-fill" />
  if (state === 'some')
    return (
      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
        <circle cx="6" cy="6" r="5" fill="#fff" stroke="#8A5A00" strokeWidth="1.5" />
        <path d="M6 1 A5 5 0 0 0 6 11 Z" fill="#FFC83D" stroke="#8A5A00" strokeWidth="1.5" />
      </svg>
    )
  return <span className="h-3 w-3 rounded-full border-2 border-gray-400 bg-white" />
}

function MonthView({ selected, setSelected, ctx, onMenu }: { selected: string; setSelected: (d: string) => void; ctx: PCtx; onMenu: (h: Homework) => void }) {
  const { homework, ensureRange } = useApp()
  const [monthOffset, setMonthOffset] = useState(0)
  const base = parse(TODAY)
  const firstDate = new Date(base.getFullYear(), base.getMonth() + monthOffset, 1)
  const first = iso(firstDate)
  const daysInMonth = new Date(firstDate.getFullYear(), firstDate.getMonth() + 1, 0).getDate()
  const lead = (firstDate.getDay() + 6) % 7
  const cells = [...Array(lead).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => addDays(first, i))]
  // 달력에 보이는 날짜(최대 42일)의 숙제를 불러온다
  useEffect(() => {
    void ensureRange(addDays(first, -lead), addDays(first, daysInMonth - 1))
    setSelected(monthOffset === 0 ? TODAY : first)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [monthOffset])
  const stateOf = (d: string): 'all' | 'some' | 'none' | null => {
    const items = homework.filter((h) => h.date === d && !h.excluded)
    if (!items.length || d > TODAY) return null
    const n = items.filter((h) => h.done).length
    return n === items.length ? 'all' : n > 0 ? 'some' : 'none'
  }
  const list = homework.filter((h) => h.date === selected || (h.start && h.start <= selected && h.date > selected))

  return (
    <div className="space-y-4 px-4 py-4 pb-28">
      <Card className="px-3 pb-3">
        <div className="mb-2 flex items-center justify-between">
          <button className="flex h-11 w-11 items-center justify-center rounded-full text-gray-700 hover:bg-gray-100" onClick={() => setMonthOffset((o) => o - 1)} aria-label="이전 달">
            <ChevronLeft size={22} />
          </button>
          <span className="t-strong text-gray-800">
            {firstDate.getFullYear()}년 {firstDate.getMonth() + 1}월
          </span>
          <button className="flex h-11 w-11 items-center justify-center rounded-full text-gray-700 hover:bg-gray-100" onClick={() => setMonthOffset((o) => o + 1)} aria-label="다음 달">
            <ChevronRight size={22} />
          </button>
        </div>
        <div className="grid grid-cols-7 text-center">
          {['월', '화', '수', '목', '금', '토', '일'].map((w) => (
            <span key={w} className="t-caption pb-1 text-gray-600">
              {w}
            </span>
          ))}
          {cells.map((d, i) =>
            d ? (
              <button
                key={d}
                onClick={() => setSelected(d)}
                className={cx('flex h-14 flex-col items-center justify-center gap-1 rounded-[12px]', selected === d ? 'bg-sky-50' : 'hover:bg-gray-50')}
                aria-pressed={selected === d}
              >
                <span
                  className={cx(
                    't-caption tnum flex h-7 w-7 items-center justify-center rounded-full',
                    d === TODAY && 'ring-2 ring-sky-400',
                    selected === d ? 'font-bold text-sky-700' : 'text-gray-800',
                  )}
                >
                  {dayNum(d)}
                </span>
                <DayDot state={stateOf(d)} />
              </button>
            ) : (
              <span key={`b${i}`} />
            ),
          )}
        </div>
        <div className="t-caption mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-gray-200 pt-3 text-gray-600">
          <span className="flex items-center gap-1.5">
            <DayDot state="all" /> 모두 완료
          </span>
          <span className="flex items-center gap-1.5">
            <DayDot state="some" /> 일부
          </span>
          <span className="flex items-center gap-1.5">
            <DayDot state="none" /> 아직
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-3.5 w-3.5 rounded-full ring-2 ring-sky-400" /> 오늘
          </span>
        </div>
      </Card>

      <PlanDay key={selected} date={selected} title={longDate(selected)} items={list} ctx={ctx} onMenu={onMenu} />
    </div>
  )
}

/* ---------- LYR-003 지난주 복사 ---------- */
function CopySheet({ open, onClose, targetDays, ctx }: { open: boolean; onClose: () => void; targetDays: string[]; ctx: PCtx }) {
  const { homework, copyWeek, ensureRange } = useApp()
  const prevStart = addDays(targetDays[0], -7)
  useEffect(() => {
    if (open) void ensureRange(prevStart, addDays(prevStart, 6))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, prevStart])
  const source = useMemo(() => {
    const src = targetDays.map((d) => addDays(d, -7))
    return homework.filter((h) => src.includes(h.date)).map((h) => ({ id: h.id, subject: h.subject, title: h.title, idx: src.indexOf(h.date), excluded: !!h.excluded }))
  }, [homework, targetDays])
  const [checked, setChecked] = useState<boolean[]>([])
  const [busy, setBusy] = useState(false)
  useEffect(() => setChecked(source.map((s) => !s.excluded)), [source, open])
  const hasExisting = homework.some((h) => targetDays.includes(h.date))
  const n = checked.filter(Boolean).length

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="지난주 계획 가져오기"
      footer={
        <div className="flex gap-2">
          <Btn variant="subtle" size="lg" className="flex-1" onClick={onClose}>
            취소
          </Btn>
          <Btn
            size="lg"
            className="flex-[2]"
            disabled={n === 0 || busy}
            onClick={async () => {
              setBusy(true)
              const made = await copyWeek(prevStart, targetDays[0], source.filter((_, i) => checked[i]).map((s) => s.id))
              setBusy(false)
              if (made == null) return
              onClose()
              ctx.toast(`${made}개의 숙제를 가져왔어요`)
            }}
          >
            {n}개 가져오기
          </Btn>
        </div>
      }
    >
      <p className="t-caption mb-3 text-gray-600">
        {md(prevStart)} ~ {dayNum(addDays(targetDays[6], -7))}일 계획을 {md(targetDays[0])} 주로 복사해요.
      </p>
      {hasExisting && (
        <div className="t-caption mb-3 flex items-start gap-2 rounded-[12px] bg-warn-bg px-3 py-2.5 text-warn-text">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" /> 이미 숙제가 있어요. 추가로 넣을까요?
        </div>
      )}
      {source.length === 0 && <p className="t-body py-8 text-center text-gray-600">지난주에 등록한 숙제가 없어요</p>}
      <ul className="divide-y divide-gray-200 rounded-[16px] border border-gray-200">
        {source.map((s, i) => (
          <li key={s.id}>
            <label className="flex min-h-14 cursor-pointer items-center gap-3 px-3">
              <input
                type="checkbox"
                checked={!!checked[i]}
                onChange={() => setChecked((c) => c.map((v, j) => (j === i ? !v : v)))}
                className="h-5 w-5 accent-[#1E6FB8]"
              />
              <span className="t-caption w-6 font-semibold text-gray-600">{wd(targetDays[s.idx])}</span>
              <SubjectIcon subject={s.subject} size={28} />
              <span className="t-body min-w-0 flex-1 truncate text-gray-800"><Raw>{s.title}</Raw></span>
              {s.excluded && <span className="t-caption text-gray-500">지난주 제외</span>}
            </label>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}

/* ---------- SCR-005 숙제 등록 ---------- */
const RECENT = [
  { subject: 'math' as SubjectKey, title: '수학 익힘' },
  { subject: 'korean' as SubjectKey, title: '받아쓰기 연습' },
  { subject: 'reading' as SubjectKey, title: '책 20쪽 읽기' },
  { subject: 'english' as SubjectKey, title: '영어 단어 10개' },
]
const WD_KEYS = ['월', '화', '수', '목', '금', '토', '일']

export function HomeworkForm({ ctx, date: initialDate }: { ctx: PCtx; date: string }) {
  const { addHomework, addSeries, activeSubjects } = useApp()
  const [saving, setSaving] = useState(false)
  const [subject, setSubject] = useState<SubjectKey | null>(null)
  const [title, setTitle] = useState('')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(initialDate)
  const [stars, setStars] = useState(1)
  const [mode, setMode] = useState<'day' | 'period' | 'repeat'>('day')
  const repeat = mode === 'repeat'
  const [until, setUntil] = useState(addDays(initialDate, 4))
  const [wds, setWds] = useState<number[]>([])
  const [end, setEnd] = useState(addDays(initialDate, 41))

  const maxEnd = addDays(date, 92)
  const repeatDates = useMemo(() => {
    if (!repeat) return []
    const out: string[] = []
    for (let d = date; d <= end && d <= maxEnd; d = addDays(d, 1)) {
      if (wds.includes((parse(d).getDay() + 6) % 7)) out.push(d)
    }
    return out
  }, [repeat, date, end, wds, maxEnd])
  // 글자 수·날짜 오류는 바로, 빈칸은 한 번 건드렸거나 저장을 누른 뒤에 알려 준다
  const [tried, setTried] = useState(false)
  const [titleTouched, setTitleTouched] = useState(false)
  const errs = {
    subject: subject ? '' : '과목을 골라 주세요',
    title: title.trim() ? overText(title, 30) : '숙제 이름을 적어 주세요',
    amount: overText(amount, 30),
    date: date > addDays(TODAY, 366) || date < addDays(TODAY, -366) ? '오늘부터 1년 안의 날짜를 골라 주세요' : '',
    until: mode === 'period' ? periodErr(date, until) : '',
    weekdays: repeat && wds.length === 0 ? '요일을 하나 이상 골라 주세요' : '',
    end: !repeat ? '' : end < date ? '끝나는 날은 시작하는 날과 같거나 뒤여야 해요' : end > maxEnd ? `최대 3개월이에요. ${md(maxEnd)}까지 고를 수 있어요` : wds.length > 0 && repeatDates.length === 0 ? '이 기간에는 고른 요일이 없어요' : '',
  }
  const valid = !Object.values(errs).some(Boolean)
  const titleErr = title.trim() || tried || titleTouched ? errs.title : ''

  async function save() {
    setTried(true)
    if (!valid || !subject || saving) return
    setSaving(true)
    const base = { subject, title: title.trim(), amount: amount.trim() || undefined, stars }
    if (repeat) {
      const made = await addSeries({ ...base, weekdays: wds.map((i) => i + 1), startDate: date, endDate: end })
      setSaving(false)
      if (made == null) return
      ctx.toast(`${made}개의 숙제를 만들었어요`)
    } else {
      const ok = await addHomework([mode === 'period' ? { ...base, start: date, date: until } : { ...base, date }])
      setSaving(false)
      if (!ok) return
      ctx.toast('숙제를 등록했어요')
    }
    ctx.back()
  }

  return (
    <>
      <header className="flex h-14 shrink-0 items-center border-b border-gray-200 bg-white px-2">
        <Btn variant="ghost" className="text-gray-600 hover:bg-gray-100" onClick={ctx.back}>
          <X size={20} /> 취소
        </Btn>
        <h1 className="t-h2 flex-1 text-center font-bold text-gray-800">숙제 등록</h1>
        <Btn variant={valid ? 'primary' : 'subtle'} size="sm" disabled={saving} onClick={save} className="mr-1 disabled:text-gray-500">
          저장
        </Btn>
      </header>
      <div className="no-scrollbar flex-1 space-y-6 overflow-y-auto bg-white px-4 py-5 pb-10">
        <div>
          <Label>최근 입력</Label>
          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
            {RECENT.map((r) => (
              <button
                key={r.title}
                onClick={() => {
                  setSubject(r.subject)
                  setTitle(r.title)
                }}
                className="t-caption flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-gray-100 pr-3 pl-1.5 font-semibold text-gray-800 hover:bg-gray-200"
              >
                <SubjectIcon subject={r.subject} size={24} />
                {r.title}
              </button>
            ))}
          </div>
        </div>

        <div>
          <Label required>과목</Label>
          <div className="grid grid-cols-4 gap-2">
            {SUBJECT_ORDER.filter((k) => activeSubjects.includes(k)).map((s) => {
              const sub = SUBJECTS[s]
              const on = subject === s
              return (
                <button
                  key={s}
                  onClick={() => setSubject(s)}
                  aria-pressed={on}
                  className={cx(
                    'flex h-[72px] flex-col items-center justify-center gap-1 rounded-[12px] transition',
                    on ? 'border-2 border-sky-700 bg-sky-50' : 'border border-gray-200 bg-white hover:bg-gray-50',
                  )}
                >
                  <SubjectIcon subject={s} size={32} />
                  <span className={cx('t-caption font-semibold', on ? 'text-sky-700' : 'text-gray-800')}>{sub.name}</span>
                </button>
              )
            })}
          </div>
          <FieldError>{tried && errs.subject}</FieldError>
        </div>

        <div>
          <Label required>숙제 이름</Label>
          <input value={title} aria-label="숙제 이름" aria-invalid={!!titleErr} onBlur={() => setTitleTouched(true)} onChange={(e) => setTitle(e.target.value)} placeholder="예: 수학 익힘" className={cx(inputCls, titleErr && inputErrCls)} />
          <FieldError>{titleErr}</FieldError>
        </div>
        <div>
          <Label>분량</Label>
          <input value={amount} aria-label="분량" onChange={(e) => setAmount(e.target.value)} placeholder="예: 1~10번" className={cx(inputCls, errs.amount && inputErrCls)} />
          <FieldError>{errs.amount}</FieldError>
        </div>
        <div>
          <Label required>언제 할까요?</Label>
          <Segmented
            value={mode}
            onChange={setMode}
            options={[
              { v: 'day', l: '하루' },
              { v: 'period', l: '기간' },
              { v: 'repeat', l: '반복' },
            ]}
          />
          <p className="t-caption mt-2 mb-4 text-gray-600">
            {mode === 'day' ? '고른 날에 한 번 해요.' : mode === 'period' ? '기간 안에 한 번만 하면 돼요. 별도 한 번 받아요.' : '고른 요일마다 해요. 할 때마다 별을 받아요.'}
          </p>
          <Label>{mode === 'day' ? '숙제할 날' : '시작하는 날'}</Label>
          <input
            type="date"
            aria-label={mode === 'day' ? '숙제할 날' : '시작하는 날'}
            value={date}
            onChange={(e) => {
              const v = e.target.value
              if (!v) return
              if (v >= until) setUntil(addDays(v, 4))
              setDate(v)
            }}
            className={cx(inputCls, errs.date && inputErrCls)}
          />
          <FieldError>{errs.date}</FieldError>
          {date < TODAY && !errs.date && (
            <p className="t-caption mt-2 flex items-center gap-1.5 text-warn-text">
              <AlertTriangle size={15} /> 지난 날짜예요. 기록을 고치는 용도로만 쓰세요
            </p>
          )}
          {mode === 'period' && (
            <div className="anim-fade mt-4">
              <Label>끝나는 날</Label>
              <input type="date" aria-label="끝나는 날" value={until} min={addDays(date, 1)} max={maxEnd} onChange={(e) => e.target.value && setUntil(e.target.value)} className={cx(inputCls, errs.until && inputErrCls)} />
              {errs.until ? <FieldError>{errs.until}</FieldError> : <p className="t-caption mt-1.5 text-gray-600">아이 화면에는 다 할 때까지 매일 보여요. 최대 3개월이에요.</p>}
            </div>
          )}
          {repeat && (
            <div className="anim-fade mt-4 space-y-4 rounded-[16px] border border-gray-200 px-4 py-4">
              <div className="flex justify-between gap-1">
                {WD_KEYS.map((w, i) => {
                  const on = wds.includes(i)
                  return (
                    <button
                      key={w}
                      onClick={() => setWds((l) => (on ? l.filter((x) => x !== i) : [...l, i]))}
                      aria-pressed={on}
                      className={cx(
                        't-strong flex h-11 w-11 items-center justify-center rounded-full transition',
                        on ? 'bg-sky-700 text-white' : 'border border-gray-200 bg-white text-gray-800 hover:bg-gray-50',
                      )}
                    >
                      {w}
                    </button>
                  )
                })}
              </div>
              <div>
                <Label>끝나는 날</Label>
                <input type="date" aria-label="끝나는 날" value={end} min={date} max={maxEnd} onChange={(e) => e.target.value && setEnd(e.target.value)} className={cx(inputCls, errs.end && inputErrCls)} />
                {errs.end ? <FieldError>{errs.end}</FieldError> : <p className="t-caption mt-1.5 text-gray-600">최대 3개월까지 만들 수 있어요.</p>}
              </div>
              {tried && <FieldError>{errs.weekdays}</FieldError>}
              <p className={cx('t-strong rounded-[12px] px-3 py-2.5', repeatDates.length ? 'bg-sky-50 text-sky-700' : 'bg-gray-100 text-gray-600')}>
                {wds.length === 0 ? '요일을 하나 이상 골라 주세요' : `${repeatDates.length}개의 숙제를 만들어요`}
              </p>
            </div>
          )}
        </div>
        <div>
          <Label>별 (포인트)</Label>
          <div className="flex items-center gap-3">
            <Stepper value={stars} min={1} max={5} onChange={setStars} />
            <span className="flex gap-0.5" aria-hidden>
              {Array.from({ length: stars }, (_, i) => (
                <StarShape key={i} size={18} stroke="#8A5A00" strokeWidth={1.2} />
              ))}
            </span>
          </div>
          <p className="t-caption mt-2 text-gray-600">큰 숙제는 별을 더 줄 수 있어요. (1~5)</p>
        </div>
      </div>
    </>
  )
}

/* ---------- SCR-006 체크 확인 ---------- */
export function Checks({ ctx, initialDate }: { ctx: PCtx; initialDate: string }) {
  const app = useApp()
  const [date, setDate] = useState(initialDate)
  const removeHomework = useDeleteHomework()
  const remove = async (h: Homework, following: boolean) => {
    if (await removeHomework(h, following)) ctx.toast('숙제를 삭제했어요')
  }
  const [menu, setMenu] = useState<Homework | null>(null)
  const [edit, setEdit] = useState<{ h: Homework; toDone: boolean } | null>(null)
  const [editHw, setEditHw] = useState<Homework | null>(null)
  const [hist, setHist] = useState<Homework | null>(null)
  const [exclude, setExclude] = useState<Homework | null>(null)
  const [move, setMove] = useState<Homework | null>(null)
  const items = app.homework.filter((h) => onDay(h, date))
  const counted = items.filter((h) => !h.excluded)
  const done = counted.filter((h) => h.done).length
  const cheers = app.dayCheers.filter((c) => c.date === date)
  const { ensureRange } = app
  useEffect(() => {
    void ensureRange(addDays(date, -3), addDays(date, 3))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date])

  return (
    <>
      <PHeader title="체크 확인" onBack={ctx.back} nav={ctx.nav} />
      <div className="flex shrink-0 items-center border-b border-gray-200 bg-white px-2 py-2">
        <button onClick={() => setDate(addDays(date, -1))} className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-gray-100" aria-label="전날">
          <ChevronLeft size={22} />
        </button>
        <div className="flex-1 text-center">
          <p className="t-strong text-gray-800">{longDate(date)}</p>
          <p className="t-caption tnum text-gray-600">
            {counted.length}개 중 {done}개 완료 · 제외 {items.length - counted.length}
          </p>
        </div>
        <button onClick={() => setDate(addDays(date, 1))} className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-gray-100" aria-label="다음 날">
          <ChevronRight size={22} />
        </button>
      </div>
      <div className="no-scrollbar flex-1 space-y-3 overflow-y-auto px-4 py-4 pb-8">
        {items.length === 0 && (
          <Card className="py-8 text-center">
            <p className="t-body text-gray-600">이 날은 숙제가 없어요.</p>
            <Btn className="mt-3" onClick={() => ctx.nav({ id: 'homework', date })}>
              숙제 추가
            </Btn>
          </Card>
        )}
        {items.map((h) => (
          <Card key={h.id} className={cx(h.excluded && 'bg-gray-50')}>
            <div className="flex gap-3">
              <button
                disabled={!!h.excluded}
                onClick={() => setEdit({ h, toDone: !h.done })}
                aria-label={`${h.title} ${h.done ? '완료 취소' : '완료로 바꾸기'}`}
                aria-pressed={h.done}
                className="-m-2.5 flex h-11 w-11 shrink-0 items-center justify-center disabled:opacity-40"
              >
                <span className={cx('flex h-6 w-6 items-center justify-center rounded-[7px]', h.done ? 'bg-sky-700' : 'border-2 border-gray-400 bg-white')}>
                  {h.done && <Check size={16} color="#fff" strokeWidth={3.5} />}
                </span>
              </button>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <SubjectIcon subject={h.subject} size={28} />
                  <p className="t-strong min-w-0 flex-1 truncate text-gray-800">
                    <Raw>{h.title}</Raw> {h.amount && <span className="font-normal text-gray-600">{h.amount}</span>}
                  </p>
                  <button onClick={() => setMenu(h)} className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full text-gray-600 hover:bg-gray-100" aria-label="더보기">
                    <MoreHorizontal size={20} />
                  </button>
                </div>
                <p className="t-caption mt-1 text-gray-600">
                  {h.excluded
                    ? `제외 · ${h.excluded}`
                    : h.done
                      ? `${h.doneBy} ${h.doneAt} ${h.doneBy === app.child.name ? '체크' : '완료로 바꿈'}`
                      : h.repeat
                        ? '아직 · 반복 숙제'
                        : h.start
                          ? `아직 · ${untilText(h.date)} 하면 돼요`
                          : '아직'}
                  {h.moved && (
                    <span className="ml-1.5">
                      <MovedBadge n={h.moved} />
                    </span>
                  )}
                </p>
                {h.note && <p className="t-caption mt-1.5 rounded-[8px] bg-sky-50 px-2.5 py-1.5 text-gray-800">{h.note.from}: "{h.note.text}"</p>}
                {h.cheer && (
                  <p className="t-caption mt-1.5 flex items-center gap-1 rounded-[8px] bg-star-100 px-2.5 py-1.5 text-gray-800">
                    <Heart size={13} className="text-[#B5316F]" fill="#B5316F" /> {h.cheer.from}: {h.cheer.text}
                    {h.cheer.id && h.cheer.authorId === app.guardian?.id && <CheerActions id={h.cheer.id} text={h.cheer.text} />}
                  </p>
                )}
                {canMove(h) && (
                  <Btn variant="secondary" size="sm" className="mt-2.5" onClick={() => setMove(h)}>
                    <CalendarArrowDown size={15} /> 다른 날로 옮기기
                  </Btn>
                )}
                {h.done && !h.cheer && (
                  <Btn variant="secondary" size="sm" className="mt-2.5" onClick={() => ctx.openCheer({ homeworkId: h.id, date, label: h.title })}>
                    <Heart size={15} /> 칭찬
                  </Btn>
                )}
              </div>
            </div>
          </Card>
        ))}

        <section className="pt-3">
          <h2 className="t-h2 mb-2 text-gray-800">오늘의 칭찬</h2>
          <Card className="space-y-2">
            {cheers.length === 0 && <p className="t-body text-gray-600">아직 남긴 칭찬이 없어요.</p>}
            {cheers.map((c) => (
              <p key={c.id} className="t-body flex items-center gap-2 text-gray-800">
                <Heart size={16} className="text-[#B5316F]" fill="#B5316F" />
                <b className="font-semibold">{c.from}:</b> {c.text}
                {c.authorId === app.guardian?.id && <CheerActions id={c.id} text={c.text} />}
              </p>
            ))}
            <Btn variant="ghost" size="sm" className="-ml-2" onClick={() => ctx.openCheer({ date, label: longDate(date) })}>
              <Plus size={16} /> 칭찬 남기기
            </Btn>
          </Card>
        </section>
      </div>

      <ActionSheet
        open={!!menu}
        onClose={() => setMenu(null)}
        title={menu?.title ?? ''}
        items={
          menu
            ? [
                ...(!menu.excluded ? [{ label: menu.done ? '아직으로 바꾸기' : '완료로 바꾸기', onClick: () => setEdit({ h: menu, toDone: !menu.done }) }] : []),
                menu.excluded
                  ? { label: '제외 취소', onClick: () => app.excludeHomework(menu.id, undefined) }
                  : { label: '제외하기 (완수율에서 빼요)', onClick: () => setExclude(menu) },
                { label: '숙제 수정', onClick: () => setEditHw(menu) },
                { label: '이력 보기', onClick: () => setHist(menu) },
                ...deleteItems(menu, remove),
              ]
            : []
        }
      />

      <EditHomeworkSheet h={editHw} onClose={() => setEditHw(null)} onDone={(m) => { setEditHw(null); ctx.toast(m) }} />
      <MoveSheet h={move} onClose={() => setMove(null)} onMoved={(to) => { setMove(null); ctx.toast(`${longDate(to)}로 옮겼어요`) }} />
      <HistorySheet h={hist} onClose={() => setHist(null)} />

      <CheckEditSheet
        open={!!edit}
        title={edit?.h.title ?? ''}
        toDone={!!edit?.toDone}
        onClose={() => setEdit(null)}
        onSave={async (note) => {
          if (!edit) return
          const cur = edit
          setEdit(null)
          if (await app.parentSetCheck(cur.h.id, cur.toDone, note)) ctx.toast(cur.toDone ? '완료로 바꿨어요' : '아직으로 바꿨어요. 받은 포인트는 회수돼요')
        }}
      />

      <ExcludeSheet
        h={exclude}
        onClose={() => setExclude(null)}
        onSave={async (reason) => {
          const cur = exclude
          setExclude(null)
          if (!cur) return
          if (await app.excludeHomework(cur.id, reason || '제외')) ctx.toast('제외했어요. 완수율 계산에서 빠져요')
        }}
      />
    </>
  )
}

/** LYR-004 제외 처리 */
function ExcludeSheet({ h, onClose, onSave }: { h: Homework | null; onClose: () => void; onSave: (r: string) => void }) {
  const [reason, setReason] = useState('감기')
  return (
    <Sheet
      open={!!h}
      onClose={onClose}
      title="제외하기"
      footer={
        <div className="flex gap-2">
          <Btn variant="subtle" size="lg" className="flex-1" onClick={onClose}>
            취소
          </Btn>
          <Btn size="lg" className="flex-1" disabled={!reason.trim() || !!overText(reason, 20)} onClick={() => onSave(reason.trim())}>
            제외하기
          </Btn>
        </div>
      }
    >
      <p className="t-body mb-4 text-gray-600">
        <b className="font-semibold text-gray-800">{h?.title}</b>을(를) 완수율 계산에서 빼요. 아이 화면에서도 보이지 않아요.
      </p>
      <div className="mb-3 flex flex-wrap gap-2">
        {['감기', '가족 행사', '학원 휴강'].map((r) => (
          <Chip key={r} selected={reason === r} onClick={() => setReason(r)}>
            {r}
          </Chip>
        ))}
      </div>
      <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="직접 입력" className={cx(inputCls, overText(reason, 20) && inputErrCls)} />
      <FieldError>{overText(reason, 20)}</FieldError>
    </Sheet>
  )
}
