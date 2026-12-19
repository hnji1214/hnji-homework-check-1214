"use client"
// 숙제 자동 등록: 사진·음성·글 넣기, 승인 카드, 이력, 위임 범위 설정
import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, Camera, Check, ClipboardPaste, Images, Mic, Pencil, Settings2, Trash2, X, type LucideIcon } from 'lucide-react'
import { useApp } from '../store'
import { errText, http } from '@/lib/client/api'
import { SUBJECTS, SUBJECT_ORDER, TODAY, addDays, longDate, md, mdHm, subjectKeyOf, type Draft, type IntakeMode, type IntakeSource } from '../data'
import { Raw, Sheet, StarShape, SubjectIcon, cx } from '../shared/ui'
import { Btn, Card, Chip, FieldError, Label, PHeader, SectionHead, Segmented, Stepper, inputCls, inputErrCls, overText, type PCtx } from './pui'
import { useDialog } from './Dialog'

const SOURCE: Record<IntakeSource, { name: string; icon: LucideIcon }> = {
  PHOTO: { name: '학원 알림장 사진', icon: Camera },
  VOICE: { name: '음성', icon: Mic },
  TEXT: { name: '학교 공지', icon: ClipboardPaste },
}
const ORDER: IntakeSource[] = ['PHOTO', 'VOICE', 'TEXT']

/* ---------- 사진 줄이기: 글씨가 읽힐 만큼만 남기고 JPEG로 바꾼다 ---------- */
async function shrinkPhoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const k = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight))
    const cv = document.createElement('canvas')
    cv.width = Math.max(1, Math.round(img.naturalWidth * k))
    cv.height = Math.max(1, Math.round(img.naturalHeight * k))
    const g = cv.getContext('2d')!
    g.fillStyle = '#fff'
    g.fillRect(0, 0, cv.width, cv.height)
    g.drawImage(img, 0, 0, cv.width, cv.height)
    // 서버 한도(4MB)를 넘지 않을 때까지 화질을 낮춘다
    for (const q of [0.85, 0.7, 0.5]) {
      const b64 = cv.toDataURL('image/jpeg', q).split(',')[1]
      if (b64.length < 3_500_000) return b64
    }
    throw new Error('too large')
  } finally {
    URL.revokeObjectURL(url)
  }
}

/* ---------- 음성 인식 (브라우저 기능) ---------- */
type Recognition = {
  lang: string
  interimResults: boolean
  continuous: boolean
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}
function newRecognition(): Recognition | null {
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition }
  const C = w.SpeechRecognition ?? w.webkitSpeechRecognition
  return C ? new C() : null
}

const VOICE_ERR: Record<string, string> = {
  'not-allowed': '마이크를 쓸 수 없어요. 브라우저 설정에서 이 사이트의 마이크를 허용해 주세요',
  'service-not-allowed': '이 기기에서 음성 인식이 꺼져 있어요. 아이폰은 설정에서 받아쓰기를 켜 주세요',
  'audio-capture': '마이크를 찾지 못했어요. 다른 앱이 마이크를 쓰고 있는지 확인해 주세요',
  network: '음성 인식 서비스에 연결하지 못했어요. 인터넷을 확인하거나 키보드 마이크를 써 주세요',
  'language-not-supported': '이 브라우저는 한국어 음성 인식이 안 돼요. 키보드 마이크를 써 주세요',
  aborted: '음성 인식이 끊겼어요. 다시 눌러 말해 주세요',
  start: '마이크를 켜지 못했어요. 다시 눌러 주세요',
}

/* ---------- 홈: 넣기 버튼 3개 + 승인 대기 카드 ---------- */
export function IntakeBox({ ctx }: { ctx: PCtx }) {
  const app = useApp()
  const { drafts, intakeModes: modes, intakeBusy: busy } = app
  const [sheet, setSheet] = useState<null | 'photo' | 'voice' | 'text'>(null)
  const [typed, setTyped] = useState('')
  const [typedAs, setTypedAs] = useState<'TEXT' | 'VOICE'>('TEXT')
  const [heard, setHeard] = useState('')
  const [voiceErr, setVoiceErr] = useState('')
  const rec = useRef<{ r: Recognition; wait: (ms: number) => void; clear: () => void } | null>(null)
  const camera = useRef<HTMLInputElement>(null)
  const album = useRef<HTMLInputElement>(null)
  const typedErr = typed.trim().length > 5000 ? '글이 너무 길어요. 숙제가 있는 부분만 남겨 주세요' : ''

  // 화면을 떠나면 마이크를 끈다
  useEffect(() => {
    return () => stopVoice()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function openText(as: 'TEXT' | 'VOICE') {
    setTypedAs(as)
    setTyped('')
    setSheet('text')
  }
  async function onPhoto(file: File | undefined) {
    setSheet(null)
    if (!file) return
    let data: string
    try {
      data = await shrinkPhoto(file)
    } catch {
      return ctx.toast('이 사진은 열 수 없어요. 다른 사진으로 해 주세요')
    }
    await app.submitIntake({ source: 'PHOTO', mediaType: 'image/jpeg', data })
  }
  /** 음성 인식 시작. 브라우저가 끝났다는 신호를 안 주거나 중간에 끊어도 멈춰 있지 않게, 끝내는 길을 finish 하나로 모은다 */
  function listen(retried = false) {
    stopVoice()
    const r = newRecognition()
    if (!r) {
      ctx.toast('이 브라우저는 음성 인식이 안 돼요. 키보드의 마이크로 말해 주세요')
      return openText('VOICE')
    }
    let said = ''
    let failed = ''
    const finish = () => {
      if (rec.current?.r !== r) return // 이미 끝냈거나 새로 시작한 뒤에 늦게 온 신호
      stopVoice()
      if (said.length >= 2) {
        setSheet(null)
        return void app.submitIntake({ source: 'VOICE', text: said.slice(0, 5000) })
      }
      // 바로 앞의 인식이 덜 정리돼 끊긴 경우: 한 번은 알아서 다시 시작한다
      if (failed === 'aborted' && !retried) return listen(true)
      setVoiceErr(VOICE_ERR[failed] ?? '말소리를 듣지 못했어요. 다시 눌러 말해 주세요')
    }
    r.lang = 'ko-KR'
    r.interimResults = true
    r.continuous = false
    r.onresult = (e) => {
      said = Array.from(e.results, (x) => x[0].transcript).join(' ').trim()
      setHeard(said)
      if (rec.current?.r === r) rec.current.wait(10_000)
    }
    r.onerror = (e) => {
      failed = e.error
      console.warn('[voice]', e.error)
      if (rec.current?.r === r) rec.current.wait(500) // 오류 뒤 onend 를 안 주는 브라우저가 있다
    }
    r.onend = finish
    let timer = 0
    const wait = (ms: number) => {
      window.clearTimeout(timer)
      timer = window.setTimeout(finish, ms)
    }
    rec.current = { r, wait, clear: () => window.clearTimeout(timer) }
    setHeard('')
    setVoiceErr('')
    setSheet('voice')
    wait(20_000) // 처음에는 마이크 허용 창에 답할 시간을 준다
    try {
      r.start()
    } catch {
      failed = 'start'
      finish()
    }
  }
  /** 마이크를 끄고 뒤늦은 신호를 막는다 */
  function stopVoice() {
    const cur = rec.current
    rec.current = null
    if (!cur) return
    cur.clear()
    cur.r.onresult = cur.r.onerror = cur.r.onend = null
    try {
      cur.r.abort()
    } catch {
      /* 이미 꺼짐 */
    }
  }
  function cancelVoice() {
    stopVoice()
    setSheet(null)
  }
  const start = { PHOTO: () => setSheet('photo'), VOICE: () => listen(), TEXT: () => openText('TEXT') }
  const label = { PHOTO: '알림장 사진', VOICE: '말로 하기', TEXT: '공지 붙여넣기' }
  const shown = ORDER.filter((s) => modes[s] !== 'OFF')

  // 같은 사진·글에서 나온 것끼리 묶는다
  const groups: Draft[][] = []
  for (const d of drafts) {
    const g = groups.find((x) => x[0].intakeId === d.intakeId)
    if (g) g.push(d)
    else groups.push([d])
  }

  return (
    <section aria-label="숙제 자동 등록">
      <SectionHead
        title="숙제 자동 등록"
        right={
          <Btn variant="ghost" size="sm" onClick={() => ctx.nav({ id: 'intakeSettings' })}>
            <Settings2 size={16} /> 설정
          </Btn>
        }
      />
      {shown.length > 0 ? (
        <div className="flex gap-2">
          {shown.map((s) => {
            const Icon = SOURCE[s].icon
            return (
              <button
                key={s}
                type="button"
                disabled={!!busy}
                onClick={start[s]}
                className="t-caption flex h-[84px] flex-1 flex-col items-center justify-center gap-1.5 rounded-[16px] border border-gray-200 bg-white font-semibold text-gray-800 hover:bg-gray-50 disabled:text-gray-400"
              >
                <Icon size={26} className={busy ? 'text-gray-400' : 'text-sky-700'} />
                {label[s]}
              </button>
            )
          })}
        </div>
      ) : (
        <Card>
          <p className="t-body text-gray-600">자동 등록을 모두 꺼 두었어요. 설정에서 다시 켤 수 있어요.</p>
        </Card>
      )}
      {busy && (
        <p role="status" className="t-strong mt-2 rounded-[12px] bg-sky-50 px-4 py-3 text-sky-700">
          {SOURCE[busy].name}에서 숙제를 찾고 있어요…
        </p>
      )}

      {groups.map((g) => {
        const ready = g.filter((d) => d.dueDate >= TODAY)
        return (
          <div key={g[0].intakeId} className="mt-3 space-y-2">
            {g.length > 1 && (
              <div className="flex min-h-9 items-center justify-between">
                <p className="t-caption text-gray-600">{SOURCE[g[0].source].name}에서 찾은 숙제 {g.length}개</p>
                {ready.length > 1 && <ApproveAll items={ready} ctx={ctx} />}
              </div>
            )}
            {g.map((d) => (
              <DraftCard key={d.id} d={d} ctx={ctx} />
            ))}
          </div>
        )
      })}

      {/* 사진 */}
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden aria-label="알림장 사진 찍기" onChange={(e) => { void onPhoto(e.target.files?.[0]); e.target.value = '' }} />
      <input ref={album} type="file" accept="image/*" hidden aria-label="앨범에서 고르기" onChange={(e) => { void onPhoto(e.target.files?.[0]); e.target.value = '' }} />
      <Sheet open={sheet === 'photo'} onClose={() => setSheet(null)} title="알림장 사진">
        <div className="space-y-2 pb-4">
          <Btn size="lg" className="w-full" onClick={() => camera.current?.click()}>
            <Camera size={20} /> 사진 찍기
          </Btn>
          <Btn variant="secondary" size="lg" className="w-full" onClick={() => album.current?.click()}>
            <Images size={20} /> 앨범에서 고르기
          </Btn>
          <p className="t-caption pt-1 text-gray-600">숙제를 읽으려고 사진을 AI 서비스(Claude)로 보내요. 이 앱에는 사진을 저장하지 않아요.</p>
        </div>
      </Sheet>

      {/* 음성 */}
      <Sheet
        open={sheet === 'voice'}
        onClose={cancelVoice}
        title={voiceErr ? '듣지 못했어요' : '듣고 있어요'}
        footer={
          voiceErr ? (
            <div className="flex gap-2">
              <Btn variant="secondary" size="lg" className="flex-1" onClick={() => openText('VOICE')}>
                글로 적기
              </Btn>
              <Btn size="lg" className="flex-1" onClick={() => listen()}>
                <Mic size={20} /> 다시 말하기
              </Btn>
            </div>
          ) : (
            <Btn
              size="lg"
              className="w-full"
              onClick={() => {
                rec.current?.wait(1500) // 끝났다는 신호가 안 오면 지금까지 들은 말로 진행한다
                rec.current?.r.stop()
              }}
            >
              <Check size={20} /> 말 끝났어요
            </Btn>
          )
        }
      >
        <div className="flex flex-col items-center gap-4 py-4 text-center">
          <span className={cx('flex h-20 w-20 items-center justify-center rounded-full', voiceErr ? 'bg-gray-100 text-gray-500' : 'animate-pulse bg-sky-50 text-sky-700')}>
            <Mic size={36} />
          </span>
          {voiceErr ? <p role="alert" className="t-strong text-gray-800">{voiceErr}</p> : <p aria-live="polite" className={cx('t-h2', heard ? 'text-gray-800' : 'text-gray-500')}>
            {heard || '예: 내일 수학 익힘책 23쪽까지'}
          </p>}
        </div>
      </Sheet>

      {/* 글 */}
      <Sheet
        open={sheet === 'text'}
        onClose={() => setSheet(null)}
        title={typedAs === 'TEXT' ? '학교 공지 붙여넣기' : '말로 적기'}
        footer={
          <Btn
            size="lg"
            className="w-full"
            disabled={typed.trim().length < 2 || !!typedErr || !!busy}
            onClick={() => {
              setSheet(null)
              void app.submitIntake({ source: typedAs, text: typed.trim() })
            }}
          >
            숙제 찾기
          </Btn>
        }
      >
        <div className="space-y-2 pb-4">
          {typedAs === 'TEXT' && (
            <Btn
              variant="secondary"
              className="w-full"
              onClick={async () => {
                try {
                  const t = await navigator.clipboard.readText()
                  if (t.trim()) setTyped(t)
                  else ctx.toast('복사한 글이 없어요. 공지를 먼저 복사해 주세요')
                } catch {
                  ctx.toast('아래 칸을 길게 눌러 붙여넣어 주세요')
                }
              }}
            >
              <ClipboardPaste size={18} /> 복사한 글 붙여넣기
            </Btn>
          )}
          <textarea
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            aria-label={typedAs === 'TEXT' ? '학교 공지 내용' : '말한 내용'}
            placeholder={typedAs === 'TEXT' ? '학교 알림 앱이나 문자에서 복사한 글을 넣어 주세요' : '키보드의 마이크를 누르고 말해 주세요'}
            className={cx(inputCls, 'h-40 resize-none py-3', typedErr && inputErrCls)}
          />
          <FieldError>{typedErr}</FieldError>
          <p className="t-caption text-gray-600">숙제를 찾으려고 이 글을 AI 서비스(Claude)로 보내요.</p>
        </div>
      </Sheet>
    </section>
  )
}

/** 승인 뒤 안내: 아이 화면에는 오늘·내일 숙제만 보인다 */
function approvedText(name: string, first: string) {
  if (first <= TODAY) return `승인했어요. ${name} 화면에 바로 보여요`
  return first === addDays(TODAY, 1) ? `승인했어요. ${name} 화면 '내일 숙제'에 보여요` : `승인했어요. ${md(addDays(first, -1))}부터 ${name} 화면에 보여요`
}

function ApproveAll({ items, ctx }: { items: Draft[]; ctx: PCtx }) {
  const app = useApp()
  const [busy, setBusy] = useState(false)
  return (
    <Btn
      size="sm"
      disabled={busy}
      onClick={async () => {
        setBusy(true)
        const ok = await app.approveDrafts(items.map((d) => d.id))
        setBusy(false)
        if (ok) ctx.toast(`숙제 ${items.length}개를 승인했어요`)
      }}
    >
      <Check size={16} /> {items.length}개 모두 승인
    </Btn>
  )
}

const relDay = (d: string) => (d === TODAY ? ' (오늘)' : d === addDays(TODAY, 1) ? ' (내일)' : '')
const whenText = (d: Pick<Draft, 'startDate' | 'dueDate'>) => `${d.startDate ? `${md(d.startDate)} ~ ` : ''}${longDate(d.dueDate)}${relDay(d.dueDate)}`

function Warn({ children }: { children: React.ReactNode }) {
  return (
    <p className="t-caption mt-2 flex items-center gap-1.5 text-warn-text">
      <AlertTriangle size={15} className="shrink-0" /> {children}
    </p>
  )
}

/* ---------- 승인 카드 ---------- */
function DraftCard({ d, ctx }: { d: Draft; ctx: PCtx }) {
  const app = useApp()
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState(false)
  const key = subjectKeyOf(d.subject)
  const [subject, setSubject] = useState(key)
  const [title, setTitle] = useState(d.title)
  const [amount, setAmount] = useState(d.amount ?? '')
  const [start, setStart] = useState(d.startDate ?? '')
  const [date, setDate] = useState(d.dueDate)
  const [stars, setStars] = useState(d.points)
  const Icon = SOURCE[d.source].icon
  const past = d.dueDate < TODAY
  const errs = {
    title: title.trim() ? overText(title, 30) : '숙제 이름을 적어 주세요',
    amount: overText(amount, 30),
    date: date < TODAY ? '오늘이나 그 뒤 날짜를 골라 주세요' : date > addDays(TODAY, 366) ? '1년 안의 날짜를 골라 주세요' : '',
    start: !start ? '' : start >= date ? '시작하는 날은 끝나는 날보다 앞이어야 해요' : date > addDays(start, 92) ? '기간은 최대 3개월이에요' : '',
  }
  const valid = !Object.values(errs).some(Boolean)

  async function run(fn: () => Promise<boolean>, done: string) {
    setBusy(true)
    const ok = await fn()
    setBusy(false)
    if (ok) ctx.toast(done)
  }

  return (
    <article aria-label={`승인 대기: ${d.title}`} className="rounded-[16px] border-2 border-sky-700 bg-white p-4">
      <p className="t-caption flex items-center gap-1.5 text-gray-600">
        <Icon size={16} className="text-sky-700" /> {SOURCE[d.source].name} · {mdHm(d.createdAt)}
      </p>
      {!editing ? (
        <>
          <div className="mt-2 flex items-center gap-3">
            <SubjectIcon subject={key} size={44} />
            <div className="min-w-0 flex-1">
              <p className="t-h2 [overflow-wrap:anywhere] text-gray-800">
                <span style={{ color: SUBJECTS[key].fg }}>[{d.subject.name}]</span> <Raw wrap>{d.title}</Raw> {d.amount}
              </p>
              <p className="t-strong mt-0.5 flex items-center gap-2 text-sky-700">
                {whenText(d)}
                <span className="t-caption inline-flex items-center gap-0.5 font-semibold text-star-700">
                  <StarShape size={14} /> {d.points}
                </span>
              </p>
            </div>
          </div>
          {d.quote && <p className="t-caption mt-2 rounded-[10px] bg-gray-50 px-3 py-2 [overflow-wrap:anywhere] text-gray-600">원문: "{d.quote}"</p>}
          {d.dateGuessed && <Warn>날짜가 적혀 있지 않아 {d.dueDate === TODAY ? '오늘로' : `${md(d.dueDate)}로`} 넣었어요</Warn>}
          {past && <Warn>지난 날짜예요. 수정에서 날짜를 바꿔 주세요</Warn>}
          {d.duplicate && <Warn>같은 날 같은 이름의 숙제가 이미 있어요</Warn>}
          <div className="mt-3 flex gap-2">
            <Btn variant="subtle" disabled={busy} onClick={() => run(() => app.rejectDraft(d.id), '거절했어요. 아이 화면에는 나오지 않아요')}>
              거절
            </Btn>
            <Btn variant="secondary" disabled={busy} onClick={() => setEditing(true)}>
              <Pencil size={16} /> 수정
            </Btn>
            <Btn className="flex-1" disabled={busy || past} onClick={() => run(() => app.approveDrafts([d.id]), approvedText(app.child.name, d.startDate ?? d.dueDate))}>
              <Check size={18} /> 승인
            </Btn>
          </div>
        </>
      ) : (
        <div className="mt-3 space-y-4">
          <div>
            <Label>과목</Label>
            <div className="flex flex-wrap gap-2">
              {SUBJECT_ORDER.filter((k) => k === key || app.activeSubjects.includes(k)).map((k) => (
                <Chip key={k} selected={subject === k} onClick={() => setSubject(k)}>
                  {k === key ? d.subject.name : SUBJECTS[k].name}
                </Chip>
              ))}
            </div>
          </div>
          <div>
            <Label>숙제 이름</Label>
            <input value={title} aria-label="숙제 이름" onChange={(e) => setTitle(e.target.value)} className={cx(inputCls, errs.title && inputErrCls)} />
            <FieldError>{errs.title}</FieldError>
          </div>
          <div>
            <Label>분량</Label>
            <input value={amount} aria-label="분량" onChange={(e) => setAmount(e.target.value)} className={cx(inputCls, errs.amount && inputErrCls)} />
            <FieldError>{errs.amount}</FieldError>
          </div>
          <div>
            <Label>언제 할까요?</Label>
            <Segmented value={start ? 'period' : 'day'} onChange={(v) => {
              if (v === 'day') return setStart('')
              const s = start || (date > TODAY ? TODAY : date)
              setStart(s)
              if (date <= s) setDate(addDays(s, 4))
            }} options={[{ v: 'day', l: '하루' }, { v: 'period', l: '기간' }]} />
            {start && (
              <div className="mt-3">
                <p className="t-caption mb-1 text-gray-600">시작하는 날</p>
                <input type="date" aria-label="시작하는 날" value={start} onChange={(e) => e.target.value && setStart(e.target.value)} className={cx(inputCls, errs.start && inputErrCls)} />
                <FieldError>{errs.start}</FieldError>
              </div>
            )}
            <p className="t-caption mt-3 mb-1 text-gray-600">{start ? '끝나는 날' : '숙제할 날'}</p>
            <input type="date" aria-label={start ? '끝나는 날' : '숙제할 날'} value={date} min={TODAY} onChange={(e) => e.target.value && setDate(e.target.value)} className={cx(inputCls, errs.date && inputErrCls)} />
            <FieldError>{errs.date}</FieldError>
          </div>
          <div>
            <Label>별 (포인트)</Label>
            <Stepper value={stars} min={1} max={5} onChange={setStars} />
          </div>
          <div className="flex gap-2">
            <Btn variant="subtle" disabled={busy} onClick={() => setEditing(false)}>
              <X size={16} /> 닫기
            </Btn>
            <Btn
              className="flex-1"
              disabled={busy || !valid}
              onClick={() =>
                run(
                  () => app.approveEdited(d.id, { subject: subject === key ? undefined : subject, title: title.trim(), amount: amount.trim(), startDate: start || null, dueDate: date, points: stars }),
                  approvedText(app.child.name, start || date),
                )
              }
            >
              <Check size={18} /> 고쳐서 등록
            </Btn>
          </div>
        </div>
      )}
    </article>
  )
}

/* ---------- 자동 등록 이력 ---------- */
function decision(d: Draft): { text: string; tone: string } {
  if (d.status === 'PENDING') return { text: '승인 대기 중', tone: 'text-sky-700' }
  const at = d.decidedAt ? mdHm(d.decidedAt) : ''
  if (d.status === 'REJECTED') return { text: `${d.decidedBy ?? '보호자'} 거절 · ${at}`, tone: 'text-gray-600' }
  if (d.autoApproved) return { text: `승인 없이 자동 등록 · ${at}`, tone: 'text-warn-text' }
  return { text: `${d.decidedBy ?? '보호자'} ${d.edited ? '고쳐서 승인' : '승인'} · ${at}`, tone: 'text-done-text' }
}

export function IntakeHistory({ ctx }: { ctx: PCtx }) {
  const app = useApp()
  const dialog = useDialog()
  const [items, setItems] = useState<Draft[] | null>(null)
  const [next, setNext] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function load(cursor?: string) {
    setBusy(true)
    try {
      const r = await http.get<{ items: Draft[]; nextCursor: string | null }>(`/api/homework-drafts?view=history&limit=50${cursor ? `&cursor=${cursor}` : ''}`)
      setItems((l) => (cursor ? [...(l ?? []), ...r.items] : r.items))
      setNext(r.nextCursor)
    } catch (e) {
      app.say(errText(e))
      setItems((l) => l ?? [])
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function remove(list: Draft[]) {
    const homeworkIds = list.map((d) => d.homework!.id)
    setBusy(true)
    let p: { count: number; stars: number }
    try {
      p = await http.post('/api/homework-drafts/remove', { homeworkIds, dryRun: true })
    } catch (e) {
      app.say(errText(e))
      await load()
      return
    } finally {
      setBusy(false)
    }
    const sure = await dialog.confirm({
      title: list.length > 1 ? `함께 등록된 숙제 ${p.count}개를 모두 삭제할까요?` : `'${list[0].title}' 숙제를 삭제할까요?`,
      body: `${p.stars > 0 ? `${app.child.name} 별 ${p.stars}개가 회수돼요. 이미 쓴 별은 앞으로 받을 별에서 빠져요.` : '아직 받은 별이 없어서 회수되는 별은 없어요.'}\n아이 화면에서도 사라지고 되돌릴 수 없어요.`,
      okLabel: '삭제',
      danger: true,
    })
    if (!sure) return
    if (await app.removeIntakeHomeworks(homeworkIds)) {
      ctx.toast(p.stars > 0 ? `삭제했어요. 별 ${p.stars}개를 회수했어요` : '삭제했어요')
      const gone = new Set(homeworkIds)
      setItems((l) => l?.map((d) => (d.homework && gone.has(d.homework.id) ? { ...d, homework: { ...d.homework, deleted: true } } : d)) ?? l)
    }
  }

  const groups: Draft[][] = []
  for (const d of items ?? []) {
    const g = groups[groups.length - 1]
    if (g?.[0].intakeId === d.intakeId) g.push(d)
    else groups.push([d])
  }
  const live = (d: Draft) => !!d.homework && !d.homework.deleted

  return (
    <>
      <PHeader title="자동 등록 이력" onBack={ctx.back} />
      <div className="no-scrollbar flex-1 space-y-4 overflow-y-auto px-4 py-4 pb-8">
        {items === null && <p className="t-body py-8 text-center text-gray-600">불러오는 중이에요…</p>}
        {items?.length === 0 && <p className="t-body py-8 text-center text-gray-600">아직 자동으로 등록한 숙제가 없어요.</p>}
        {groups.map((g) => {
          const Icon = SOURCE[g[0].source].icon
          const alive = g.filter(live)
          return (
            <Card key={g[0].id} className="divide-y divide-gray-200 p-0">
              <div className="flex min-h-12 items-center gap-2 px-4 py-2">
                <Icon size={18} className="shrink-0 text-sky-700" />
                <p className="t-caption flex-1 text-gray-600">
                  {mdHm(g[0].createdAt)} · {SOURCE[g[0].source].name}
                  {g[0].createdBy && ` · ${g[0].createdBy}`}
                </p>
                {alive.length > 1 && (
                  <Btn variant="ghost" size="sm" className="text-danger-text" disabled={busy} onClick={() => void remove(alive)}>
                    {alive.length}개 모두 삭제
                  </Btn>
                )}
              </div>
              {g.map((d) => {
                const r = decision(d)
                return (
                  <div key={d.id} className="flex min-h-16 items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className={cx('t-strong [overflow-wrap:anywhere]', d.homework?.deleted ? 'text-gray-500 line-through' : 'text-gray-800')}>
                        [{d.subject.name}] <Raw wrap>{d.title}</Raw> {d.amount}
                      </p>
                      <p className="t-caption text-gray-600">{whenText(d)}</p>
                      <p className={cx('t-caption font-semibold', r.tone)}>
                        {r.text}
                        {d.homework?.deleted && <span className="text-gray-600"> · 등록 후 삭제함</span>}
                      </p>
                    </div>
                    {live(d) && (
                      <button type="button" aria-label={`${d.title} 삭제`} disabled={busy} onClick={() => void remove([d])} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-gray-600 hover:bg-gray-100">
                        <Trash2 size={20} />
                      </button>
                    )}
                  </div>
                )
              })}
            </Card>
          )
        })}
        {next && (
          <Btn variant="subtle" className="w-full" disabled={busy} onClick={() => void load(next)}>
            더 보기
          </Btn>
        )}
      </div>
    </>
  )
}

/* ---------- 위임 범위 설정 ---------- */
const MODE_HELP: Record<IntakeMode, string> = {
  AUTO: '찾은 숙제를 승인 없이 바로 아이 화면에 보여 줘요. 날짜가 안 적혀 있거나 지났거나 겹치는 숙제는 그래도 물어봐요.',
  ASK: '찾은 숙제를 보호자가 승인해야 아이 화면에 보여요.',
  OFF: '이 방법을 쓰지 않아요. 홈에서 버튼이 사라져요.',
}

export function IntakeSettings({ ctx }: { ctx: PCtx }) {
  const app = useApp()
  const dialog = useDialog()
  async function change(s: IntakeSource, m: IntakeMode) {
    if (m === app.intakeModes[s]) return
    if (m === 'AUTO' && !(await dialog.confirm({ title: `${SOURCE[s].name} 숙제를 승인 없이 등록할까요?`, body: '잘못 읽은 숙제도 아이 화면에 바로 보일 수 있어요. 이력에서 확인하고 지울 수 있어요.', okLabel: '자동 등록 허용' }))) return
    if (await app.setIntakeMode(s, m)) ctx.toast('바꿨어요')
  }
  return (
    <>
      <PHeader title="숙제 자동 등록 설정" onBack={ctx.back} />
      <div className="no-scrollbar flex-1 space-y-4 overflow-y-auto px-4 py-4 pb-8">
        {ORDER.map((s) => {
          const Icon = SOURCE[s].icon
          return (
            <Card key={s}>
              <p className="t-strong mb-3 flex items-center gap-2 text-gray-800">
                <Icon size={20} className="text-sky-700" /> {SOURCE[s].name}
              </p>
              <div role="group" aria-label={SOURCE[s].name}>
                <Segmented value={app.intakeModes[s]} onChange={(m) => void change(s, m)} options={[{ v: 'AUTO', l: '자동 등록' }, { v: 'ASK', l: '승인 필요' }, { v: 'OFF', l: '끄기' }]} />
              </div>
              <p className="t-caption mt-2 text-gray-600">{MODE_HELP[app.intakeModes[s]]}</p>
            </Card>
          )
        })}
        <Btn variant="secondary" size="lg" className="w-full" onClick={() => ctx.nav({ id: 'intakeHistory' })}>
          자동 등록 이력 보기
        </Btn>
      </div>
    </>
  )
}
