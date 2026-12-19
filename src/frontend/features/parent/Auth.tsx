"use client"
import { useEffect, useState, type ReactNode } from 'react'
import { AlertCircle, AlertTriangle, Check, ChevronLeft, Eye, EyeOff, Loader2, Lock, Mail, ShieldCheck, Smartphone, Tablet } from 'lucide-react'
import { useApp } from '../store'
import { http, isApiError } from '@/lib/client/api'
import { SUBJECTS, SUBJECT_ORDER } from '../data'
import { Mascot, SubjectIcon, cx } from '../shared/ui'
import { AVATARS, Avatar, type AvatarKey } from '../shared/avatars'
import { Btn, FieldError, Label, Segmented, Stepper, inputCls, inputErrCls, overText } from './pui'
import { INVITE_CODE_RE, PASSWORD_HINT, PASSWORD_MAX, PASSWORD_MIN, type InviteInvalidReason } from '@/lib/shared/limits'

type Toast = (t: string) => void

/* ---------- 공통 ---------- */
function Field({
  label,
  required,
  value,
  onChange,
  type = 'text',
  placeholder,
  error,
  hint,
  autoComplete,
  onBlur,
}: {
  label: string
  required?: boolean
  value: string
  onChange: (v: string) => void
  type?: 'text' | 'email' | 'password'
  placeholder?: string
  error?: string
  hint?: string
  autoComplete?: string
  onBlur?: () => void
}) {
  const [show, setShow] = useState(false)
  const isPw = type === 'password'
  return (
    <div>
      <Label required={required}>{label}</Label>
      <div className="relative">
        <input
          type={isPw && !show ? 'password' : type === 'email' ? 'email' : 'text'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          onBlur={onBlur}
          aria-label={label}
          aria-invalid={!!error}
          className={cx(inputCls, isPw && 'pr-12', error && inputErrCls)}
        />
        {isPw && (
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            aria-label={show ? '비밀번호 숨기기' : '비밀번호 보기'}
            className="absolute top-0.5 right-0.5 flex h-11 w-11 items-center justify-center rounded-[10px] text-gray-600 hover:bg-gray-100"
          >
            {show ? <EyeOff size={20} /> : <Eye size={20} />}
          </button>
        )}
      </div>
      {error ? (
        <FieldError>{error}</FieldError>
      ) : (
        hint && <p className="t-caption mt-1.5 text-gray-600">{hint}</p>
      )}
    </div>
  )
}

function ErrorBox({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="t-body flex items-start gap-2 rounded-[12px] border border-danger-text/30 bg-danger-bg px-4 py-3 text-danger-text">
      <AlertCircle size={20} className="mt-0.5 shrink-0" />
      <div className="flex-1">{children}</div>
    </div>
  )
}

function SubmitBtn({ loading, disabled, children, onClick }: { loading?: boolean; disabled?: boolean; children: ReactNode; onClick: () => void }) {
  return (
    <Btn size="lg" className="w-full" disabled={disabled || loading} onClick={onClick} aria-busy={loading}>
      {loading ? <Loader2 size={22} className="animate-spin" /> : children}
    </Btn>
  )
}

function BackHeader({ title, onBack, right }: { title: string; onBack: () => void; right?: ReactNode }) {
  return (
    <header className="flex h-14 shrink-0 items-center border-b border-gray-200 bg-white px-2">
      <button onClick={onBack} className="flex h-11 items-center gap-0.5 rounded-[12px] pr-3 text-gray-600 hover:bg-gray-100">
        <ChevronLeft size={24} /> <span className="t-body">뒤로</span>
      </button>
      <h1 className="t-h2 absolute left-1/2 -translate-x-1/2 font-bold text-gray-800">{title}</h1>
      <div className="ml-auto">{right}</div>
    </header>
  )
}

function Logo({ size = 88 }: { size?: number }) {
  return (
    <div className="flex flex-col items-center text-center">
      <Mascot size={size} mood="hello" />
      <p className="font-kid mt-3 text-[26px] leading-[34px] font-extrabold text-gray-800">우리집 숙제 체크</p>
      <p className="t-body mt-1 text-gray-600">스스로 해낸 오늘, 다 같이 응원해</p>
    </div>
  )
}

/** 입력값 검사 문구. 빈 문자열이면 통과 */
const emailErrOf = (v: string) => (!v.trim() ? '이메일을 적어 주세요' : emailOk(v.trim()) ? '' : '이메일 형식을 확인해 주세요 (예: mom@example.com)')
const newPwErrOf = (v: string) => (v.length < PASSWORD_MIN ? `${PASSWORD_HINT}으로 만들어 주세요${v ? ` (지금 ${v.length}자)` : ''}` : v.length > PASSWORD_MAX ? `${PASSWORD_MAX}자까지 쓸 수 있어요` : '')
const nameErrOf = (v: string, max: number, empty: string) => (v.trim() ? overText(v, max) : empty)

/** 칸을 벗어나거나 제출을 눌렀을 때부터 그 칸의 오류를 보여 준다. 서버가 돌려준 칸별 오류는 값을 고치면 사라진다 */
function useFieldErrors<K extends string>(local: Record<K, string>) {
  const [touched, setTouched] = useState<Partial<Record<K, boolean>>>({})
  const [server, setServer] = useState<Partial<Record<K, string>>>({})
  return {
    ok: !Object.values(local).some(Boolean),
    of: (k: K) => (touched[k] && local[k]) || server[k] || '',
    touch: (k: K) => () => setTouched((t) => ({ ...t, [k]: true })),
    touchAll: () => setTouched(Object.fromEntries(Object.keys(local).map((k) => [k, true])) as Record<K, boolean>),
    clear: (k: K) => setServer((s) => ({ ...s, [k]: undefined })),
    setServer,
  }
}

const emailOk = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)
/** 비동기 작업 중 표시. 끝나면 로딩을 해제한다 */
function useBusy() {
  const [loading, setLoading] = useState(false)
  const run = async <T,>(fn: () => Promise<T>): Promise<T> => {
    setLoading(true)
    try {
      return await fn()
    } finally {
      setLoading(false)
    }
  }
  return { loading, run }
}

/* ---------- 흐름 ---------- */
export default function AuthFlow({ toast }: { toast: Toast }) {
  const { parentAuth } = useApp()
  return (
    <div className="flex h-full flex-col bg-white">
      {parentAuth === 'boot' && (
        <div className="flex flex-1 items-center justify-center">
          <Loader2 size={32} className="animate-spin text-gray-400" aria-label="불러오는 중" />
        </div>
      )}
      {parentAuth === 'login' && <Login />}
      {parentAuth === 'signup' && <Signup />}
      {parentAuth === 'reset' && <Reset />}
      {parentAuth === 'invite' && <Invite toast={toast} />}
      {parentAuth === 'onboarding' && <Onboarding toast={toast} />}
    </div>
  )
}

/* ---------- SCR-001 로그인 ---------- */
function Login() {
  const app = useApp()
  const { setParentAuth } = app
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [err, setErr] = useState('')
  const f = useFieldErrors({ email: emailErrOf(email), password: pw ? '' : '비밀번호를 적어 주세요' })
  const { loading, run } = useBusy()

  const submit = async () => {
    setErr('')
    f.touchAll()
    if (!f.ok) return
    const e = await run(() => app.login(email.trim(), pw))
    if (!e) return
    setErr(e.code === 'INVALID_CREDENTIALS' ? '이메일 또는 비밀번호가 맞지 않아요' : e.code === 'RATE_LIMITED' ? '시도가 너무 많아요. 잠시 뒤에 다시 해 주세요' : e.message)
  }

  return (
    <div className="no-scrollbar flex-1 overflow-y-auto px-6 pt-12 pb-8">
      <Logo />
      <form
        className="mt-10 space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        {err && <ErrorBox>{err}</ErrorBox>}
        <Field label="이메일" type="email" value={email} onChange={setEmail} placeholder="mom@example.com" error={f.of('email')} onBlur={email ? f.touch('email') : undefined} autoComplete="email" />
        <Field label="비밀번호" type="password" value={pw} onChange={setPw} placeholder={PASSWORD_HINT} error={f.of('password')} autoComplete="current-password" />
        <div className="pt-2">
          <SubmitBtn loading={loading} onClick={submit}>
            로그인
          </SubmitBtn>
        </div>
      </form>
      <div className="mt-3 text-center">
        <Btn variant="ghost" size="sm" className="text-gray-600" onClick={() => setParentAuth('reset')}>
          비밀번호를 잊었어요
        </Btn>
      </div>
      <div className="my-6 h-px bg-gray-200" />
      <div className="flex items-center justify-center gap-2">
        <span className="t-body text-gray-600">처음이세요?</span>
        <Btn variant="secondary" size="sm" onClick={() => setParentAuth('signup')}>
          가족 만들기
        </Btn>
      </div>
      <div className="mt-8 flex flex-col items-center gap-1">
        <Btn variant="ghost" size="sm" className="text-gray-600" onClick={() => app.openInvite(null)}>
          <Mail size={16} /> 초대 링크로 들어왔어요
        </Btn>
        <Btn variant="ghost" size="sm" className="text-gray-600" onClick={app.goKid}>
          <Tablet size={16} /> 아이 화면으로 전환
        </Btn>
      </div>
    </div>
  )
}

/* ---------- SCR-001 가입 ---------- */
function Signup() {
  const app = useApp()
  const { setParentAuth } = app
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [name, setName] = useState('')
  const [family, setFamily] = useState('')
  const [exists, setExists] = useState(false)
  const [other, setOther] = useState('')
  const { loading, run } = useBusy()
  const f = useFieldErrors({
    email: emailErrOf(email),
    password: newPwErrOf(pw),
    displayName: nameErrOf(name, 10, '부르는 이름을 적어 주세요'),
    familyName: nameErrOf(family, 20, '가족 이름을 적어 주세요'),
  })

  const submit = async () => {
    f.touchAll()
    setExists(false)
    setOther('')
    if (!f.ok) return
    const e = await run(() => app.signup({ email: email.trim(), password: pw, displayName: name.trim(), familyName: family.trim() }))
    if (!e) return
    if (e.code === 'EMAIL_EXISTS') setExists(true)
    else if (e.fields) f.setServer(e.fields)
    else setOther(e.message)
  }

  return (
    <>
      <BackHeader title="가족 만들기" onBack={() => setParentAuth('login')} />
      <div className="no-scrollbar flex-1 space-y-5 overflow-y-auto px-5 py-6">
        {other && <ErrorBox>{other}</ErrorBox>}
        {exists && (
          <ErrorBox>
            이미 가입된 이메일이에요. 로그인해 주세요
            <button onClick={() => setParentAuth('login')} className="t-strong mt-1 block underline underline-offset-2">
              로그인으로
            </button>
          </ErrorBox>
        )}
        <Field label="이메일" required type="email" value={email} onChange={(v) => { setEmail(v); f.clear('email') }} onBlur={f.touch('email')} placeholder="mom@example.com" error={f.of('email')} autoComplete="email" />
        <Field label="비밀번호" required type="password" value={pw} onChange={(v) => { setPw(v); f.clear('password') }} onBlur={f.touch('password')} hint={`${PASSWORD_HINT}, 특수문자도 쓸 수 있어요`} error={f.of('password')} autoComplete="new-password" />
        <Field label="나를 부르는 이름" required value={name} onChange={(v) => { setName(v); f.clear('displayName') }} onBlur={f.touch('displayName')} error={name.trim() ? overText(name, 10) || f.of('displayName') : f.of('displayName')} placeholder="예: 엄마" hint="아이 화면에 '엄마가 칭찬을 보냈어!'처럼 보여요" />
        <Field label="가족 이름" required value={family} onChange={(v) => { setFamily(v); f.clear('familyName') }} onBlur={f.touch('familyName')} error={family.trim() ? overText(family, 20) || f.of('familyName') : f.of('familyName')} placeholder="예: 우리집" />
        <div className="rounded-[12px] bg-sky-50 px-4 py-3">
          <p className="t-strong text-gray-800">초대를 받으셨나요?</p>
          <p className="t-caption mt-0.5 text-gray-600">초대 링크를 열면 가족에 바로 합류해요.</p>
        </div>
      </div>
      <div className="border-t border-gray-200 px-5 pt-3 pb-6">
        <SubmitBtn loading={loading} onClick={submit}>
          가족 만들기
        </SubmitBtn>
      </div>
    </>
  )
}

/* ---------- 비밀번호 재설정 (P1) ---------- */
function Reset() {
  const { setParentAuth } = useApp()
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [err, setErr] = useState('')
  const f = useFieldErrors({ email: emailErrOf(email) })
  const { loading, run } = useBusy()
  const send = async () => {
    setErr('')
    f.touchAll()
    if (!f.ok) return
    try {
      await run(() => http.post('/api/auth/password-reset', { email: email.trim() }))
      setSent(true)
    } catch (e) {
      setErr(isApiError(e) ? e.message : '잠깐 문제가 생겼어요. 다시 시도해 주세요.')
    }
  }
  return (
    <>
      <BackHeader title="비밀번호 재설정" onBack={() => setParentAuth('login')} />
      <div className="flex-1 px-5 py-8">
        {sent ? (
          <div className="anim-fade flex flex-col items-center pt-8 text-center">
            <span className="flex h-20 w-20 items-center justify-center rounded-full bg-sky-50">
              <Mail size={36} className="text-sky-700" />
            </span>
            <p className="t-h1 mt-5 text-gray-800">메일을 보냈어요</p>
            <p className="t-body mt-2 text-gray-600">
              가입한 이메일이라면 재설정 링크가 도착해요.
              <br />
              메일함을 확인해 주세요.
            </p>
            <Btn size="lg" className="mt-8 w-full" onClick={() => setParentAuth('login')}>
              로그인으로
            </Btn>
          </div>
        ) : (
          <div className="space-y-5">
            <p className="t-body text-gray-600">가입한 이메일을 적어 주시면 비밀번호를 바꿀 수 있는 링크를 보내 드려요.</p>
            {err && <ErrorBox>{err}</ErrorBox>}
            <Field label="이메일" type="email" value={email} onChange={setEmail} onBlur={email ? f.touch('email') : undefined} error={f.of('email')} placeholder="mom@example.com" />
            <SubmitBtn loading={loading} onClick={send}>
              재설정 메일 보내기
            </SubmitBtn>
          </div>
        )}
      </div>
    </>
  )
}

/* ---------- SCR-015 초대 수락 ---------- */
/** 붙여 넣은 글에서 초대 코드를 찾는다. 링크 전체, 앞뒤에 말이 섞인 메시지, 코드만 있는 경우를 받고 형식이 다르면 null */
const inviteCodeOf = (v: string) => {
  const code = /\/invite\/([^\s/?#]+)/.exec(v)?.[1] ?? v.trim()
  return INVITE_CODE_RE.test(code) ? code : null
}
const INVITE_FORMAT_ERR = '초대 링크 형식이 아니에요. .../invite/ 뒤 글자까지 링크 전체를 붙여 넣어 주세요'
const INVITE_BAD: Record<InviteInvalidReason, string> = {
  MALFORMED: '초대 링크 형식이 아니에요. 링크가 중간에 잘리지 않았는지 확인하고 전체를 다시 붙여 넣어 주세요',
  NOT_FOUND: '없는 초대 링크예요. 링크가 정확한지 확인해 주세요',
  USED: '이미 사용한 초대 링크예요. 링크는 한 번만 쓸 수 있어요. 보내 준 분께 새 링크를 부탁해 주세요',
  EXPIRED: '기간이 지난 초대 링크예요. 보내 준 분께 새 링크를 부탁해 주세요',
  REVOKED: '보낸 분이 취소한 초대 링크예요. 보내 준 분께 새 링크를 부탁해 주세요',
}
const inviteBadText = (data?: Record<string, unknown>) => INVITE_BAD[data?.reason as InviteInvalidReason] ?? '쓸 수 없는 초대 링크예요. 보내 준 분께 새 링크를 부탁해 주세요'
type InviteInfo = { familyName: string; inviterName: string; inviteeLabel: string | null; expiresAt: string }

function Invite({ toast }: { toast: Toast }) {
  const app = useApp()
  const { setParentAuth, inviteCode } = app
  const [raw, setRaw] = useState('')
  const [info, setInfo] = useState<InviteInfo | null>(null)
  const [bad, setBad] = useState('')
  const [tab, setTab] = useState<'new' | 'have'>('new')
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [name, setName] = useState('')
  const [err, setErr] = useState('')
  const { loading, run } = useBusy()

  useEffect(() => {
    setInfo(null)
    setBad('')
    if (!inviteCode) return
    http
      .get<InviteInfo>(`/api/invites/${encodeURIComponent(inviteCode)}`)
      .then((d) => {
        setInfo(d)
        setName((n) => n || d.inviteeLabel || '')
      })
      .catch((e) => setBad(isApiError(e, 'INVITE_INVALID') ? inviteBadText(e.data) : isApiError(e) ? e.message : '잠깐 문제가 생겼어요'))
  }, [inviteCode])

  const until = info ? `${Number(info.expiresAt.slice(5, 7))}월 ${Number(info.expiresAt.slice(8, 10))}일까지 쓸 수 있어요` : ''
  const f = useFieldErrors({
    email: emailErrOf(email),
    password: tab === 'new' ? newPwErrOf(pw) : pw ? '' : '비밀번호를 적어 주세요',
    displayName: tab === 'new' ? nameErrOf(name, 10, '부를 이름을 적어 주세요') : '',
  })
  const [linkTried, setLinkTried] = useState(false)
  const linkErr = !raw.trim() ? (linkTried ? '초대 링크를 붙여 넣어 주세요' : '') : inviteCodeOf(raw) ? '' : INVITE_FORMAT_ERR

  const accept = async () => {
    if (!inviteCode) return
    setErr('')
    f.touchAll()
    if (!f.ok) return
    const e = await run(() => app.acceptInvite(inviteCode, { mode: tab === 'new' ? 'SIGNUP' : 'LOGIN', email: email.trim(), password: pw, displayName: name.trim() }))
    if (!e) return toast(`"${info?.familyName ?? '우리집'}"에 합류했어요`)
    if (e.code === 'EMAIL_EXISTS') {
      setTab('have')
      setErr('이미 가입된 이메일이에요. 비밀번호를 넣고 합류해 주세요')
    } else if (e.code === 'INVALID_CREDENTIALS') setErr('이메일 또는 비밀번호가 맞지 않아요')
    else if (e.code === 'ALREADY_IN_FAMILY') setErr('이미 다른 가족에 속한 계정이에요')
    else if (e.code === 'INVITE_INVALID') setBad(inviteBadText(e.data))
    else if (e.fields) f.setServer(e.fields)
    else setErr(e.message)
  }

  return (
    <>
      <BackHeader title="초대 수락" onBack={() => setParentAuth('login')} />
      <div className="no-scrollbar flex-1 overflow-y-auto px-5 py-6">
        {!inviteCode ? (
          <div className="space-y-4">
            <p className="t-body text-gray-600">받은 초대 링크를 붙여 넣어 주세요.</p>
            <Field label="초대 링크" value={raw} onChange={setRaw} placeholder="https://.../invite/..." error={linkErr} />
            <SubmitBtn
              onClick={() => {
                setLinkTried(true)
                const code = inviteCodeOf(raw)
                if (code) app.openInvite(code)
              }}
            >
              확인하기
            </SubmitBtn>
          </div>
        ) : bad ? (
          <div className="space-y-4">
            <ErrorBox>{bad}</ErrorBox>
            <Btn variant="secondary" size="lg" className="w-full" onClick={() => app.openInvite(null)}>
              다른 링크 넣기
            </Btn>
          </div>
        ) : !info ? (
          <div className="flex justify-center py-16">
            <Loader2 size={28} className="animate-spin text-gray-400" aria-label="불러오는 중" />
          </div>
        ) : (
          <>
            <div className="flex flex-col items-center rounded-[20px] bg-star-100 px-5 py-6 text-center">
              <Mascot size={64} mood="cheer" />
              <p className="t-h1 mt-3 text-gray-800">
                {info.inviterName}님이 "{info.familyName}"에 초대했어요
              </p>
              {info.inviteeLabel && <p className="t-body mt-1 text-gray-800">{info.inviteeLabel}(으)로 함께해 주세요</p>}
              <p className="t-caption mt-2 rounded-full bg-white/70 px-3 py-1 text-gray-600">{until}</p>
            </div>
            <div className="mt-6">
              <Segmented
                value={tab}
                onChange={setTab}
                options={[
                  { v: 'new', l: '처음이에요' },
                  { v: 'have', l: '계정이 있어요' },
                ]}
              />
            </div>
            <div className="mt-5 space-y-4">
              {err && <ErrorBox>{err}</ErrorBox>}
              <Field label="이메일" required type="email" value={email} onChange={(v) => { setEmail(v); f.clear('email') }} onBlur={f.touch('email')} error={f.of('email')} placeholder="grandma@example.com" autoComplete="email" />
              <Field label="비밀번호" required type="password" value={pw} onChange={(v) => { setPw(v); f.clear('password') }} onBlur={f.touch('password')} error={f.of('password')} placeholder={PASSWORD_HINT} autoComplete={tab === 'new' ? 'new-password' : 'current-password'} />
              {tab === 'new' && <Field label="부를 이름" required value={name} onChange={(v) => { setName(v); f.clear('displayName') }} onBlur={f.touch('displayName')} error={f.of('displayName')} hint="아이 화면에 이 이름으로 보여요" />}
            </div>
          </>
        )}
      </div>
      {inviteCode && info && !bad && (
        <div className="border-t border-gray-200 px-5 pt-3 pb-6">
          <SubmitBtn loading={loading} onClick={accept}>
            가족에 합류하기
          </SubmitBtn>
        </div>
      )}
    </>
  )
}

/* ---------- SCR-002 온보딩 ---------- */
const WEAK = ['0000', '1111', '2222', '3333', '4444', '5555', '6666', '7777', '8888', '9999', '1234', '4321', '0123', '9876', '1004']

function PinBoxes({ value, onChange, label, invalid }: { value: string; onChange: (v: string) => void; label: string; invalid?: boolean }) {
  return (
    <label className="relative block w-fit">
      <span className="sr-only">{label}</span>
      <div className="flex gap-2.5">
        {Array.from({ length: 4 }, (_, i) => (
          <span
            key={i}
            className={cx(
              't-h1 tnum flex h-14 w-14 items-center justify-center rounded-[12px] border bg-white text-gray-800',
              invalid ? 'border-2 border-danger-text' : i === value.length ? 'border-2 border-sky-700' : 'border-gray-400',
            )}
          >
            {value[i] ? '•' : ''}
          </span>
        ))}
      </div>
      <input
        inputMode="numeric"
        pattern="[0-9]*"
        maxLength={4}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 4))}
        className="absolute inset-0 cursor-pointer opacity-0"
        aria-label={label}
      />
    </label>
  )
}

function StepIndicator({ step }: { step: number }) {
  return (
    <div className="flex items-center gap-2" aria-label={`3단계 중 ${step}단계`}>
      {[1, 2, 3].map((s, i) => (
        <div key={s} className="flex items-center gap-2">
          {i > 0 && <span className={cx('h-0.5 w-8 rounded-full', s <= step ? 'bg-sky-700' : 'bg-gray-200')} />}
          <span
            className={cx(
              't-badge flex h-6 w-6 items-center justify-center rounded-full',
              s < step ? 'bg-sky-700 text-white' : s === step ? 'bg-sky-700 text-white ring-4 ring-sky-50' : 'bg-gray-200 text-gray-600',
            )}
          >
            {s < step ? <Check size={13} strokeWidth={3.5} /> : s}
          </span>
        </div>
      ))}
      <span className="t-caption tnum ml-auto text-gray-600">{step}/3</span>
    </div>
  )
}

function Onboarding({ toast }: { toast: Toast }) {
  const app = useApp()
  const [step, setStep] = useState(1)
  const [name, setName] = useState('')
  const [avatar, setAvatar] = useState<AvatarKey>('bear')
  const [pin, setPin] = useState('')
  const [pin2, setPin2] = useState('')
  const [bonusOn, setBonusOn] = useState(true)
  const [editBonus, setEditBonus] = useState(false)
  const [percent, setPercent] = useState(80)
  const [points, setPoints] = useState(10)
  const [device, setDevice] = useState<'kid' | 'parent' | null>(null)
  const [deviceName, setDeviceName] = useState('거실 태블릿')
  const [err, setErr] = useState('')
  const { loading, run } = useBusy()

  const mismatch = pin.length === 4 && pin2.length === 4 && pin !== pin2
  const weak = pin.length === 4 && WEAK.includes(pin)
  const nameErr = overText(name, 10)
  const step1Ok = name.trim() && !nameErr && pin.length === 4 && pin === pin2
  const titles = ['우리 아이를 소개해 주세요', '이렇게 시작할게요', '이 기기를 누가 쓰나요?']

  async function finish() {
    setErr('')
    const e = await run(() =>
      app.finishOnboarding({
        name: name.trim(),
        avatar,
        pin,
        bonus: { enabled: bonusOn, period: 'week', criterion: 'rate', percent, points },
        deviceLabel: device === 'kid' ? deviceName.trim() : null,
      }),
    )
    if (e) {
      setErr(e.code === 'CHILD_LIMIT' ? '이미 아이가 등록되어 있어요' : e.fields ? Object.values(e.fields)[0] : e.message)
      return
    }
    if (device !== 'kid') toast('준비가 끝났어요. 첫 숙제를 등록해 볼까요?')
  }

  return (
    <>
      <header className="shrink-0 border-b border-gray-200 bg-white px-5 pt-3 pb-4">
        <div className="flex h-11 items-center">
          {step > 1 ? (
            <button onClick={() => setStep(step - 1)} className="-ml-3 flex h-11 items-center gap-0.5 rounded-[12px] pr-3 text-gray-600 hover:bg-gray-100">
              <ChevronLeft size={24} /> <span className="t-body">이전</span>
            </button>
          ) : (
            <span className="t-caption text-gray-600">{app.familyName} · 시작하기</span>
          )}
        </div>
        <h1 className="t-h1 mt-1 mb-3 text-gray-800">{titles[step - 1]}</h1>
        <StepIndicator step={step} />
      </header>

      <div className="no-scrollbar flex-1 overflow-y-auto px-5 py-6">
        {err && (
          <div className="mb-4">
            <ErrorBox>{err}</ErrorBox>
          </div>
        )}
        {step === 1 && (
          <div className="anim-fade space-y-6">
            <Field label="이름 또는 별명" required value={name} onChange={setName} error={nameErr} placeholder="예: 민지" />
            <div>
              <Label required>아바타 고르기</Label>
              <div className="grid grid-cols-4 gap-2">
                {AVATARS.map((a) => (
                  <button
                    key={a.key}
                    onClick={() => setAvatar(a.key)}
                    aria-pressed={avatar === a.key}
                    className={cx(
                      'relative flex flex-col items-center gap-1 rounded-[16px] py-2 transition',
                      avatar === a.key ? 'bg-sky-50 ring-2 ring-sky-700' : 'hover:bg-gray-50',
                    )}
                  >
                    <Avatar k={a.key} size={56} />
                    <span className={cx('t-caption', avatar === a.key ? 'font-semibold text-sky-700' : 'text-gray-600')}>{a.name}</span>
                    {avatar === a.key && (
                      <span className="absolute top-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-sky-700">
                        <Check size={12} color="#fff" strokeWidth={3.5} />
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-4">
              <div>
                <Label required>PIN 4자리</Label>
                <p className="t-caption -mt-1 mb-2.5 text-gray-600">아이가 로그인할 때 써요</p>
                <PinBoxes value={pin} onChange={setPin} label="PIN 4자리" />
              </div>
              <div>
                <Label required>PIN 확인</Label>
                <PinBoxes value={pin2} onChange={setPin2} label="PIN 확인" invalid={mismatch} />
                {mismatch && (
                  <p className="t-caption mt-1.5 flex items-center gap-1 text-danger-text">
                    <AlertCircle size={15} /> 두 번호가 달라요
                  </p>
                )}
              </div>
              {weak && (
                <p className="t-caption flex items-start gap-1.5 rounded-[12px] bg-warn-bg px-3 py-2.5 text-warn-text">
                  <AlertTriangle size={16} className="mt-0.5 shrink-0" /> {pin}처럼 쉬운 번호예요. 괜찮으세요?
                </p>
              )}
            </div>
            <p className="t-caption flex items-center gap-1.5 text-gray-600">
              <ShieldCheck size={16} className="text-done-text" /> 아이 정보는 이름·아바타·PIN만 저장해요.
            </p>
          </div>
        )}

        {step === 2 && (
          <div className="anim-fade space-y-6">
            <div>
              <Label>과목</Label>
              <div className="flex flex-wrap gap-2">
                {SUBJECT_ORDER.map((s) => (
                  <span key={s} className="t-caption flex h-10 items-center gap-1.5 rounded-full border border-gray-200 bg-white pr-3.5 pl-1.5 font-semibold" style={{ color: SUBJECTS[s].fg }}>
                    <SubjectIcon subject={s} size={28} />
                    {SUBJECTS[s].name}
                  </span>
                ))}
              </div>
              <p className="t-caption mt-2 text-gray-600">나중에 더보기 &gt; 가족 관리에서 바꿀 수 있어요</p>
            </div>

            <div className={cx('rounded-[16px] border p-4 transition', bonusOn ? 'border-sky-700/30 bg-sky-50' : 'border-gray-200 bg-gray-50')}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="t-caption font-semibold text-sky-700">이번 주 보너스</p>
                  <p className="t-h2 mt-1 text-gray-800">
                    매주 숙제의 {percent}%를 하면
                    <br />
                    포인트 {points}개를 더 줘요
                  </p>
                </div>
                <Btn variant="ghost" size="sm" onClick={() => setEditBonus((v) => !v)}>
                  {editBonus ? '완료' : '바꾸기'}
                </Btn>
              </div>
              {editBonus && (
                <div className="anim-fade mt-4 space-y-3 border-t border-sky-700/20 pt-4">
                  <div className="flex items-center justify-between">
                    <span className="t-strong text-gray-800">목표</span>
                    <Stepper value={percent} min={50} max={100} step={5} onChange={setPercent} unit="%" />
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="t-strong text-gray-800">보너스</span>
                    <Stepper value={points} min={1} max={100} onChange={setPoints} unit="개" />
                  </div>
                </div>
              )}
            </div>
            <label className="t-body flex min-h-11 cursor-pointer items-center gap-2.5 text-gray-800">
              <input type="checkbox" checked={bonusOn} onChange={(e) => setBonusOn(e.target.checked)} className="h-5 w-5 accent-[#1E6FB8]" />
              보너스 규칙 바로 켜기
            </label>
          </div>
        )}

        {step === 3 && (
          <div className="anim-fade space-y-3">
            {(
              [
                { v: 'kid', icon: Tablet, t: '아이가 쓰는 기기예요', d: '이 기기를 아이 기기로 연결해요' },
                { v: 'parent', icon: Smartphone, t: '제가 쓰는 휴대폰이에요', d: '아이 기기는 나중에 연결해요' },
              ] as const
            ).map((o) => {
              const on = device === o.v
              const Icon = o.icon
              return (
                <div
                  key={o.v}
                  role="radio"
                  aria-checked={on}
                  tabIndex={0}
                  onClick={() => setDevice(o.v)}
                  onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setDevice(o.v)}
                  className={cx('cursor-pointer rounded-[16px] p-4 transition', on ? 'border-2 border-sky-700 bg-sky-50' : 'border border-gray-200 bg-white hover:bg-gray-50')}
                >
                  <div className="flex items-center gap-3">
                    <span className={cx('flex h-12 w-12 items-center justify-center rounded-[12px]', on ? 'bg-sky-700 text-white' : 'bg-gray-100 text-gray-600')}>
                      <Icon size={26} />
                    </span>
                    <div className="flex-1">
                      <p className="t-strong text-gray-800">{o.t}</p>
                      <p className="t-caption text-gray-600">{o.d}</p>
                    </div>
                    <span className={cx('flex h-6 w-6 items-center justify-center rounded-full', on ? 'bg-sky-700' : 'border-2 border-gray-400')}>
                      {on && <Check size={14} color="#fff" strokeWidth={3.5} />}
                    </span>
                  </div>
                  {on && o.v === 'kid' && (
                    <div className="anim-fade mt-4" onClick={(e) => e.stopPropagation()}>
                      <Label>기기 이름</Label>
                      <input value={deviceName} onChange={(e) => setDeviceName(e.target.value)} className={inputCls} />
                      <p className="t-caption mt-2 flex items-center gap-1.5 text-gray-600">
                        <Lock size={14} /> 연결하면 이 기기에서는 보호자 로그인이 풀려요
                      </p>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      <div className="border-t border-gray-200 px-5 pt-3 pb-6">
        {step < 3 ? (
          <Btn size="lg" className="w-full" disabled={step === 1 && !step1Ok} onClick={() => setStep(step + 1)}>
            다음
          </Btn>
        ) : (
          <SubmitBtn loading={loading} disabled={!device || (device === 'kid' && !deviceName.trim())} onClick={finish}>
            시작하기
          </SubmitBtn>
        )}
      </div>
    </>
  )
}
