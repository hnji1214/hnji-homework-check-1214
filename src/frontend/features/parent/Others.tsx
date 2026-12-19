"use client"
import { useEffect, useState } from 'react'
import { ChevronRight, Copy, HelpCircle, History, Laptop, Link2, LogOut, Plus, Share2, Tablet, Trash2, Type, WandSparkles } from 'lucide-react'
import { useApp } from '../store'
import { errText, http } from '@/lib/client/api'
import { AVATARS, Avatar, type AvatarKey } from '../shared/avatars'
import { SUBJECTS, TODAY, WEEK, addDays, iso, mdShort, parse, subjectKeyOf, type LedgerType } from '../data'
import { Laurel, Sheet, StarShape, SubjectIcon, Switch, cx } from '../shared/ui'
import { Btn, Card, Chip, Label, PHeader, SectionHead, Segmented, Stepper, FieldError, inputCls, inputErrCls, overText, type PCtx } from './pui'
import { useDialog } from './Dialog'

/* ---------- 과목 관리 (보이기/숨기기) ---------- */
function SubjectsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const app = useApp()
  const [list, setList] = useState<{ id: string; name: string; color: string; hidden?: boolean }[]>([])
  const reload = () => app.loadSubjects().then(setList).catch(() => undefined)
  useEffect(() => {
    if (open) void reload()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  const visible = list.filter((s) => !s.hidden).length
  return (
    <Sheet open={open} onClose={onClose} title="과목 관리">
      <p className="t-caption mb-3 text-gray-600">숨긴 과목은 숙제를 등록할 때 보이지 않아요. 이미 등록한 숙제는 그대로 남아요.</p>
      <ul className="divide-y divide-gray-200 rounded-[16px] border border-gray-200">
        {list.map((s) => {
          const k = subjectKeyOf(s)
          return (
            <li key={s.id} className="flex min-h-14 items-center gap-3 px-3">
              <SubjectIcon subject={k} size={28} />
              <span className="t-body flex-1 text-gray-800">{s.name}</span>
              <Switch
                on={!s.hidden}
                label={`${s.name} 보이기`}
                onChange={async (v) => {
                  if (!v && visible <= 1) return app.say('과목은 하나 이상 보여야 해요')
                  if (await app.setSubjectHidden(s.id, !v)) await reload()
                }}
              />
            </li>
          )
        })}
      </ul>
    </Sheet>
  )
}

/* ---------- SCR-010 리포트 ---------- */
const PERIODS = ['이번 주', '지난주', '이번 달', '지난달'] as const
type ReportData = {
  summary: { total: number; done: number; excluded: number; rate: number | null }
  bySubject: { name: string; color: string; total: number; done: number; excluded: number }[]
  streak: { current: number; best: number }
  weeklyTrend: { weekStart: string; rate: number | null }[]
  bonusResults: { periodId: string; start: string; end: string; result: string; paidPoints: number }[]
  points: { earned: number; used: number }
}

/** 기간 이름 -> 조회 범위 */
function rangeOf(p: (typeof PERIODS)[number]): [string, string] {
  if (p === '이번 주') return [WEEK[0], WEEK[6]]
  if (p === '지난주') return [addDays(WEEK[0], -7), addDays(WEEK[0], -1)]
  const t = parse(TODAY)
  const off = p === '이번 달' ? 0 : -1
  return [iso(new Date(t.getFullYear(), t.getMonth() + off, 1)), iso(new Date(t.getFullYear(), t.getMonth() + off + 1, 0))]
}

export function Report({ ctx }: { ctx: PCtx }) {
  const app = useApp()
  const [period, setPeriod] = useState<(typeof PERIODS)[number]>('이번 주')
  const [rep, setRep] = useState<ReportData | null>(null)

  useEffect(() => {
    let alive = true
    const [from, to] = rangeOf(period)
    http
      .get<ReportData>(`/api/reports?from=${from}&to=${to}`)
      .then((d) => alive && setRep(d))
      .catch((e) => alive && app.say(errText(e)))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period])

  const sm = rep?.summary
  const data = {
    rate: Math.round(sm?.rate ?? 0),
    done: sm?.done ?? 0,
    total: (sm?.total ?? 0) - (sm?.excluded ?? 0),
    ex: sm?.excluded ?? 0,
    subjects: (rep?.bySubject ?? []).map((b) => [subjectKeyOf(b), b.done, b.total - b.excluded] as [string, number, number]).filter(([, , t]) => t > 0),
    got: rep?.points.earned ?? 0,
    used: rep?.points.used ?? 0,
  }
  const rates = (rep?.weeklyTrend ?? []).map((w) => ({ label: mdShort(w.weekStart), rate: Math.round(w.rate ?? 0) }))
  const last = Math.max(rates.length - 1, 1)
  const W = 320,
    H = 170,
    pl = 28,
    pr = 12,
    pt = 22,
    pb = 24
  const x = (i: number) => pl + (i * (W - pl - pr)) / last
  const y = (v: number) => pt + ((100 - v) * (H - pt - pb)) / 60 - 0
  const yc = (v: number) => y(Math.max(40, v))
  const line = rates.map((r, i) => `${i ? 'L' : 'M'}${x(i)},${yc(r.rate)}`).join(' ')
  const area = rates.length ? `${line} L${x(rates.length - 1)},${H - pb} L${x(0)},${H - pb} Z` : ''

  return (
    <>
      <PHeader title="리포트" nav={ctx.nav} />
      <div className="no-scrollbar flex-1 space-y-4 overflow-y-auto px-4 py-4 pb-8">
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
          {PERIODS.map((p) => (
            <Chip key={p} selected={period === p} onClick={() => setPeriod(p)}>
              {p}
            </Chip>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Card>
            <p className="t-caption text-gray-600">완수율</p>
            <p className="t-display tnum mt-1 text-gray-800">{data.rate}%</p>
            <p className="t-caption tnum text-gray-600">
              {data.done}/{data.total} (제외 {data.ex})
            </p>
          </Card>
          <Card>
            <p className="t-caption text-gray-600">연속 달성</p>
            <p className="t-display tnum mt-1 flex items-center gap-1 text-gray-800">
              <Laurel size={28} />
              {rep?.streak.current ?? 0}일
            </p>
            <p className="t-caption text-gray-600">최고 기록 {rep?.streak.best ?? 0}일</p>
          </Card>
        </div>

        <Card>
          <SectionHead title="과목별" />
          <div className="space-y-3">
            {data.subjects.map(([s, d, t]) => {
              const sub = SUBJECTS[s as keyof typeof SUBJECTS]
              return (
                <div key={s} className="flex items-center gap-3">
                  <SubjectIcon subject={s as keyof typeof SUBJECTS} size={28} />
                  <span className="t-body w-9 text-gray-800">{sub.name}</span>
                  <div className="h-3 flex-1 overflow-hidden rounded-[6px] bg-gray-200">
                    <div className="h-full rounded-[6px] transition-all duration-300" style={{ width: `${(d / t) * 100}%`, background: sub.fg }} />
                  </div>
                  <span className="t-caption tnum w-11 text-right text-gray-800">
                    {d}/{t}
                  </span>
                </div>
              )
            })}
          </div>
        </Card>

        <Card>
          <SectionHead title="최근 8주 완수율" right={<span className="t-caption flex items-center gap-1 text-gray-600"><span className="h-2.5 w-2.5 rounded-full bg-star-500 ring-1 ring-star-700" /> 보너스 달성</span>} />
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="최근 8주 완수율 꺾은선">
            {[100, 80, 60, 40].map((v) => (
              <g key={v}>
                <line x1={pl} x2={W - pr} y1={y(v)} y2={y(v)} stroke="#E2E6EC" />
                <text x={pl - 6} y={y(v) + 4} textAnchor="end" fontSize="11" fill="#4B5563">
                  {v}
                </text>
              </g>
            ))}
            <line x1={pl} x2={W - pr} y1={y(app.bonus.percent)} y2={y(app.bonus.percent)} stroke="#1E6FB8" strokeDasharray="3 3" opacity="0.5" />
            <path d={area} fill="#4DA8E8" opacity="0.12" />
            <path d={line} fill="none" stroke="#1E6FB8" strokeWidth="2" strokeLinejoin="round" />
            {rates.map((r, i) => (
              <g key={i}>
                <circle cx={x(i)} cy={yc(r.rate)} r={r.rate >= app.bonus.percent ? 5 : 3.5} fill={r.rate >= app.bonus.percent ? '#FFC83D' : '#1E6FB8'} stroke={r.rate >= app.bonus.percent ? '#8A5A00' : '#fff'} strokeWidth="1.5" />
                <text x={x(i)} y={yc(r.rate) - 9} textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#1F2937">
                  {r.rate}
                </text>
                <text x={x(i)} y={H - 6} textAnchor="middle" fontSize="10.5" fill="#4B5563">
                  {r.label}
                </text>
              </g>
            ))}
          </svg>
        </Card>

        <Card onClick={() => ctx.nav({ id: 'rewards', tab: 'bonus' })}>
          <SectionHead title="보너스 결과" right={<ChevronRight size={20} className="text-gray-500" />} />
          <div className="space-y-1.5">
            {(rep?.bonusResults ?? []).length === 0 && <p className="t-caption text-gray-600">아직 판정된 결과가 없어요</p>}
            {(rep?.bonusResults ?? []).slice(0, 2).map((b) => (
              <p key={b.periodId} className="t-body flex justify-between text-gray-800">
                <span className="tnum">
                  {mdShort(b.start)}~{mdShort(b.end)}
                </span>
                <span className={b.result === 'ACHIEVED' ? 'font-semibold text-done-text' : 'text-gray-600'}>{b.result === 'ACHIEVED' ? `달성 +${b.paidPoints}` : b.result === 'NO_HOMEWORK' ? '숙제 없음' : '미달성'}</span>
              </p>
            ))}
          </div>
        </Card>

        <Card onClick={() => ctx.nav({ id: 'points' })} className="flex items-center gap-3">
          <StarShape size={28} stroke="#8A5A00" strokeWidth={1.2} />
          <div className="flex-1">
            <p className="t-strong text-gray-800">포인트</p>
            <p className="t-caption tnum text-gray-600">
              받은 {data.got} · 쓴 {data.used}
            </p>
          </div>
          <span className="t-caption flex items-center text-sky-700">
            내역 <ChevronRight size={16} />
          </span>
        </Card>
      </div>
    </>
  )
}

/* ---------- SCR-012 가족 관리·설정 ---------- */
type FamilyData = {
  family: { name: string }
  guardians: { id: string; displayName: string; email: string; isOwner: boolean }[]
  child: { id: string; name: string; avatar: AvatarKey; locked: boolean } | null
  me: { id: string; isOwner: boolean }
}
type Device = { id: string; label: string; lastUsedAt: string | null; isCurrent: boolean }
type Invite = { id: string; inviteeLabel: string | null; url: string; expiresAt: string }

/** 설정 한 줄. Family 밖에 둔다: 안에 두면 다시 그릴 때마다(8초 자동 동기화 포함) 버튼이 새로 만들어져 누르던 클릭이 사라진다 */
function Row({ icon, label, onClick, right }: { icon: React.ReactNode; label: string; onClick?: () => void; right?: React.ReactNode }) {
  return (
    <div onClick={onClick} className={cx('flex min-h-14 items-center gap-3 px-4', onClick && 'cursor-pointer hover:bg-gray-50')}>
      <span className="text-gray-600">{icon}</span>
      <span className="t-body flex-1 text-gray-800">{label}</span>
      {right ?? (onClick && <ChevronRight size={20} className="text-gray-400" />)}
    </div>
  )
}

export function Family({ ctx }: { ctx: PCtx }) {
  const app = useApp()
  const dialog = useDialog()
  const [fam, setFam] = useState<FamilyData | null>(null)
  const [devices, setDevices] = useState<Device[]>([])
  const [invites, setInvites] = useState<Invite[]>([])
  const [sheet, setSheet] = useState<null | 'invite' | 'device' | 'child' | 'pin' | 'delete'>(null)
  const [busy, setBusy] = useState(false)
  const [subjectsOpen, setSubjectsOpen] = useState(false)
  // 시트 입력값
  const [label, setLabel] = useState('')
  const [created, setCreated] = useState<Invite | null>(null)
  const [cName, setCName] = useState('')
  const [cAvatar, setCAvatar] = useState<AvatarKey>('bear')
  const [pin, setPin] = useState('')
  const [confirmName, setConfirmName] = useState('')
  const isOwner = !!fam?.me.isOwner

  async function load() {
    try {
      const f = await http.get<FamilyData>('/api/family')
      setFam(f)
      const d = await http.get<{ devices: Device[] }>('/api/devices')
      setDevices(d.devices)
      if (f.me.isOwner) setInvites((await http.get<{ invites: Invite[] }>('/api/invites')).invites)
    } catch (e) {
      app.say(errText(e))
    }
  }
  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /** 시트 안에서 하는 요청: 성공하면 시트를 닫고 다시 불러온다 */
  async function act(fn: () => Promise<void>, done?: string) {
    setBusy(true)
    try {
      await fn()
      if (done) ctx.toast(done)
      await load()
      return true
    } catch (e) {
      app.say(errText(e))
      return false
    } finally {
      setBusy(false)
    }
  }
  const open = (k: NonNullable<typeof sheet>) => {
    if (k === 'child' && fam?.child) {
      setCName(fam.child.name)
      setCAvatar(fam.child.avatar)
    }
    setLabel(k === 'device' ? '거실 태블릿' : '')
    setPin('')
    setConfirmName('')
    setCreated(null)
    setSheet(k)
  }
  const copy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url)
      ctx.toast('링크를 복사했어요')
    } catch {
      ctx.toast('복사하지 못했어요. 링크를 길게 눌러 복사해 주세요')
    }
  }

  const child = fam?.child ?? { id: '', name: app.child.name, avatar: app.child.avatar, locked: false }

  return (
    <>
      <SubjectsSheet open={subjectsOpen} onClose={() => setSubjectsOpen(false)} />
      <PHeader title="가족 관리" nav={ctx.nav} />
      <div className="no-scrollbar flex-1 space-y-5 overflow-y-auto px-4 py-4 pb-8">
        <section>
          <SectionHead title="아이" />
          <Card className="flex items-center gap-3">
            <Avatar k={child.avatar} size={52} />
            <div className="flex-1">
              <p className="t-strong text-gray-800">{child.name}</p>
              <p className="t-caption text-gray-600">
                {AVATARS.find((a) => a.key === child.avatar)?.name} 아바타 · {child.locked ? 'PIN 잠김' : 'PIN 설정됨'}
              </p>
            </div>
            <Btn variant="subtle" size="sm" onClick={() => open('child')}>
              수정
            </Btn>
            <Btn variant="subtle" size="sm" onClick={() => open('pin')}>
              PIN 바꾸기
            </Btn>
          </Card>
        </section>

        <section>
          <SectionHead title="아이 기기" />
          <Card className="divide-y divide-gray-200 p-0">
            {devices.map((d) => (
              <Row
                key={d.id}
                icon={<Tablet size={22} />}
                label={`${d.label}${d.isCurrent ? ' · 이 기기' : ''}`}
                right={
                  <Btn
                    variant="ghost"
                    size="sm"
                    className="text-gray-600"
                    disabled={busy}
                    onClick={async () => {
                      if (await dialog.confirm({ title: `'${d.label}' 연결을 해제할까요?`, body: '이 기기의 아이 화면은 바로 로그아웃돼요.', okLabel: '해제', danger: true })) void act(() => http.del(`/api/devices/${d.id}`).then(() => undefined), '연결을 해제했어요')
                    }}
                  >
                    해제
                  </Btn>
                }
              />
            ))}
            {devices.length === 0 && <p className="t-caption px-4 py-4 text-gray-600">연결된 아이 기기가 없어요</p>}
            <Row icon={<Laptop size={22} />} label="이 기기를 아이 기기로 연결" onClick={() => open('device')} />
            <Row icon={<Tablet size={22} />} label="아이 화면 열기" onClick={app.goKid} />
          </Card>
        </section>

        <section>
          <SectionHead title="보호자" />
          <Card className="divide-y divide-gray-200 p-0">
            {(fam?.guardians ?? []).map((g) => (
              <div key={g.id} className="flex min-h-14 items-center gap-3 px-4">
                <span className="t-strong flex h-9 w-9 items-center justify-center rounded-full bg-sky-50 text-sky-700">{g.displayName[0]}</span>
                <div className="flex-1">
                  <p className="t-body text-gray-800">
                    {g.displayName}
                    {g.id === fam?.me.id ? ' (나)' : ''}
                  </p>
                  <p className="t-caption text-gray-600">{g.isOwner ? '소유자' : g.email}</p>
                </div>
                {isOwner && g.id !== fam?.me.id && (
                  <Btn
                    variant="ghost"
                    size="sm"
                    className="text-gray-600"
                    disabled={busy}
                    onClick={async () => {
                      if (await dialog.confirm({ title: `${g.displayName}님을 가족에서 내보낼까요?`, okLabel: '내보내기', danger: true })) void act(() => http.del(`/api/family/members/${g.id}`).then(() => undefined), '내보냈어요')
                    }}
                  >
                    내보내기
                  </Btn>
                )}
              </div>
            ))}
            {isOwner && (
              <button onClick={() => open('invite')} className="t-strong flex min-h-14 w-full items-center gap-2 px-4 text-sky-700 hover:bg-sky-50">
                <Plus size={20} /> 가족 초대하기
              </button>
            )}
          </Card>
          {isOwner && invites.length > 0 && (
            <ul className="mt-2 space-y-1 px-1">
              {invites.map((i) => (
                <li key={i.id} className="t-caption flex items-center gap-2 text-gray-600">
                  <span className="flex-1">
                    기다리는 초대: {i.inviteeLabel ?? '이름 없음'} ({mdShort(i.expiresAt.slice(0, 10))}까지)
                  </span>
                  <button onClick={() => void copy(i.url)} className="font-semibold text-sky-700">
                    링크 복사
                  </button>
                  <button aria-label="초대 폐기" onClick={async () => { if (await dialog.confirm({ title: '이 초대를 폐기할까요?', body: '보낸 링크를 더는 쓸 수 없어요.', okLabel: '폐기', danger: true })) void act(() => http.del(`/api/invites/${i.id}`).then(() => undefined), '초대를 폐기했어요') }} className="text-gray-500">
                    <Trash2 size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <SectionHead title="설정" />
          <Card className="divide-y divide-gray-200 p-0">
            <Row icon={<StarShape size={22} fill="#fff" stroke="#4B5563" strokeWidth={2} />} label="포인트 내역" onClick={() => ctx.nav({ id: 'points' })} />
            <Row icon={<Type size={22} />} label="큰 글씨 모드" right={<Switch on={app.largeText} onChange={app.setLargeText} label="큰 글씨 모드" />} />
            <Row icon={<Link2 size={22} />} label="과목 관리" onClick={() => setSubjectsOpen(true)} />
            <Row icon={<WandSparkles size={22} />} label="숙제 자동 등록 설정" onClick={() => ctx.nav({ id: 'intakeSettings' })} />
            <Row icon={<History size={22} />} label="자동 등록 이력" onClick={() => ctx.nav({ id: 'intakeHistory' })} />
            <Row icon={<LogOut size={22} />} label="로그아웃" onClick={() => void app.logout()} />
          </Card>
        </section>
        {isOwner && (
          <button onClick={() => open('delete')} className="t-caption mx-auto block py-2 text-gray-500">
            가족 삭제
          </button>
        )}
      </div>

      {/* 가족 초대 */}
      <Sheet
        open={sheet === 'invite'}
        onClose={() => setSheet(null)}
        title="가족 초대"
        footer={
          created ? (
            <div className="flex gap-2">
              <Btn variant="secondary" size="lg" className="flex-1" onClick={() => void copy(created.url)}>
                <Copy size={18} /> 링크 복사
              </Btn>
              <Btn
                size="lg"
                className="flex-1"
                onClick={() => {
                  if (navigator.share) void navigator.share({ title: `${app.familyName} 초대`, url: created.url }).catch(() => {})
                  else void copy(created.url)
                }}
              >
                <Share2 size={18} /> 공유하기
              </Btn>
            </div>
          ) : (
            <Btn
              size="lg"
              className="w-full"
              disabled={busy}
              onClick={async () => {
                setBusy(true)
                try {
                  const r = await http.post<{ invite: Invite }>('/api/invites', label.trim() ? { inviteeLabel: label.trim() } : {})
                  setCreated(r.invite)
                  await load()
                } catch (e) {
                  app.say(errText(e))
                } finally {
                  setBusy(false)
                }
              }}
            >
              초대 링크 만들기
            </Btn>
          )
        }
      >
        {created ? (
          <div className="t-body rounded-[12px] bg-gray-50 px-4 py-3 break-all text-gray-800">
            {created.url}
            <p className="t-caption mt-0.5 text-gray-600">{mdShort(created.expiresAt.slice(0, 10))}까지 쓸 수 있고, 한 번만 쓸 수 있어요</p>
          </div>
        ) : (
          <>
            <Label>부를 이름 (선택)</Label>
            <input className={inputCls} placeholder="예: 할아버지" value={label} maxLength={10} onChange={(e) => setLabel(e.target.value)} />
          </>
        )}
      </Sheet>

      {/* 이 기기를 아이 기기로 연결 */}
      <Sheet
        open={sheet === 'device'}
        onClose={() => setSheet(null)}
        title="아이 기기로 연결"
        footer={
          <Btn
            size="lg"
            className="w-full"
            disabled={busy || !label.trim()}
            onClick={async () => {
              setBusy(true)
              try {
                await http.post('/api/devices', { label: label.trim() })
                app.goKid()
              } catch (e) {
                app.say(errText(e))
                setBusy(false)
              }
            }}
          >
            연결하기
          </Btn>
        }
      >
        <Label>기기 이름</Label>
        <input className={inputCls} value={label} maxLength={20} onChange={(e) => setLabel(e.target.value)} />
        <p className="t-caption mt-2 text-gray-600">연결하면 이 기기에서는 보호자 로그인이 풀려요.</p>
      </Sheet>

      {/* 아이 정보 수정 */}
      <Sheet
        open={sheet === 'child'}
        onClose={() => setSheet(null)}
        title="아이 정보 수정"
        footer={
          <Btn
            size="lg"
            className="w-full"
            disabled={busy || !cName.trim() || !fam?.child}
            onClick={async () => {
              if (!fam?.child) return
              if (await act(() => http.patch(`/api/children/${fam.child!.id}`, { name: cName.trim(), avatar: cAvatar }).then(() => undefined), '저장했어요')) {
                setSheet(null)
                app.setChildInfo({ name: cName.trim(), avatar: cAvatar })
              }
            }}
          >
            저장
          </Btn>
        }
      >
        <Label>이름 또는 별명</Label>
        <input className={inputCls} value={cName} maxLength={10} onChange={(e) => setCName(e.target.value)} />
        <div className="mt-4 grid grid-cols-4 gap-2">
          {AVATARS.map((a) => (
            <button key={a.key} onClick={() => setCAvatar(a.key)} aria-pressed={cAvatar === a.key} className={cx('flex flex-col items-center gap-1 rounded-[16px] py-2', cAvatar === a.key ? 'bg-sky-50 ring-2 ring-sky-700' : 'hover:bg-gray-50')}>
              <Avatar k={a.key} size={48} />
              <span className="t-caption text-gray-600">{a.name}</span>
            </button>
          ))}
        </div>
      </Sheet>

      {/* PIN 바꾸기 */}
      <Sheet
        open={sheet === 'pin'}
        onClose={() => setSheet(null)}
        title="PIN 바꾸기"
        footer={
          <Btn
            size="lg"
            className="w-full"
            disabled={busy || pin.length !== 4 || !fam?.child}
            onClick={async () => {
              if (!fam?.child) return
              if (await act(() => http.put(`/api/children/${fam.child!.id}/pin`, { pin }).then(() => undefined), 'PIN을 바꿨어요. 잠겨 있었다면 풀렸어요')) setSheet(null)
            }}
          >
            저장
          </Btn>
        }
      >
        <Label>새 PIN 4자리</Label>
        <input className={inputCls} inputMode="numeric" pattern="[0-9]*" maxLength={4} type="password" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))} />
        <p className="t-caption mt-2 text-gray-600">아이가 로그인할 때 쓰는 숫자예요. 1234처럼 쉬운 번호는 피해 주세요.</p>
      </Sheet>

      {/* 가족 삭제 */}
      <Sheet
        open={sheet === 'delete'}
        onClose={() => setSheet(null)}
        title="가족 삭제"
        footer={
          <Btn
            size="lg"
            className="w-full"
            disabled={busy || confirmName !== fam?.family.name}
            onClick={async () => {
              setBusy(true)
              try {
                await http.del('/api/family', { confirmName })
                await app.logout()
              } catch (e) {
                app.say(errText(e))
                setBusy(false)
              }
            }}
          >
            모든 기록 삭제
          </Btn>
        }
      >
        <p className="t-body mb-3 text-gray-800">아이, 숙제, 포인트, 상점 등 가족의 모든 기록이 지워지고 되돌릴 수 없어요.</p>
        <Label>확인을 위해 가족 이름 &quot;{fam?.family.name}&quot;을 입력해 주세요</Label>
        <input className={inputCls} value={confirmName} onChange={(e) => setConfirmName(e.target.value)} />
        <FieldError>{confirmName && !fam?.family.name.startsWith(confirmName) && '가족 이름과 달라요'}</FieldError>
      </Sheet>
    </>
  )
}

/* ---------- SCR-011 포인트 내역 ---------- */
const TYPE_LABEL: Record<LedgerType, string> = { earn: '숙제 적립', spend: '교환 차감', adjust: '조정 +', bonus: '보너스', revoke: '회수·조정 -' }

export function Points({ ctx }: { ctx: PCtx }) {
  const app = useApp()
  const [filter, setFilter] = useState<'all' | 'earn' | 'spend' | 'adjust' | 'bonus'>('all')
  const [more, setMore] = useState(false)
  const [adjust, setAdjust] = useState(false)
  const [sign, setSign] = useState<'plus' | 'minus'>('plus')
  const [amt, setAmt] = useState(5)
  const [reason, setReason] = useState('')
  const [visible, setVisible] = useState(true)
  const rows = app.ledger.filter((l) => filter === 'all' || l.type === filter || (filter === 'adjust' && l.type === 'revoke'))
  const shown = more ? rows : rows.slice(0, 8)
  const dates = [...new Set(shown.map((l) => l.date))]

  return (
    <>
      <PHeader title="포인트 내역" onBack={ctx.back} nav={ctx.nav} />
      <div className="no-scrollbar flex-1 overflow-y-auto pb-8">
        <div className="space-y-3 border-b border-gray-200 bg-white px-4 py-4">
          <div className="grid grid-cols-3 gap-2 text-center">
            {[
              { l: '잔액', v: app.balance },
              { l: '사용 예정', v: app.reserved },
              { l: '쓸 수 있는', v: app.available },
            ].map((s, i) => (
              <div key={s.l} className={cx('rounded-[12px] py-2.5', i === 2 ? 'bg-star-100' : 'bg-gray-50')}>
                <p className="t-caption text-gray-600">{s.l}</p>
                <p className={cx('t-h1 tnum', i === 2 ? 'text-star-700' : 'text-gray-800')}>{s.v}</p>
              </div>
            ))}
          </div>
          <Btn variant="secondary" className="w-full" onClick={() => setAdjust(true)}>
            포인트 더하기 / 빼기
          </Btn>
        </div>
        <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 py-3">
          {(
            [
              ['all', '전체'],
              ['earn', '적립'],
              ['spend', '사용'],
              ['adjust', '조정'],
              ['bonus', '보너스'],
            ] as const
          ).map(([k, l]) => (
            <Chip key={k} selected={filter === k} onClick={() => setFilter(k)}>
              {l}
            </Chip>
          ))}
        </div>
        <div className="space-y-4 px-4">
          {rows.length === 0 && <Card className="t-body py-6 text-center text-gray-600">아직 포인트 변동이 없어요</Card>}
          {dates.map((d) => (
            <section key={d}>
              <p className="t-caption mb-1.5 px-1 font-semibold text-gray-600">{mdShort(d)}</p>
              <Card className="divide-y divide-gray-200 p-0">
                {shown
                  .filter((l) => l.date === d)
                  .map((l) => (
                    <div key={l.id} className="flex min-h-14 items-center gap-3 px-4 py-2">
                      <div className="min-w-0 flex-1">
                        <p className="t-body truncate text-gray-800">{l.label}</p>
                        <p className="t-caption text-gray-600">
                          {TYPE_LABEL[l.type]}
                          {l.by && ` · ${l.by}`}
                          {!l.kidVisible && ' · 아이 화면에 안 보임'}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className={cx('t-strong tnum', l.delta > 0 ? 'text-done-text' : 'text-gray-800')}>{l.delta > 0 ? `+${l.delta}` : l.delta}</p>
                        <p className="t-caption tnum text-gray-500">{l.after}</p>
                      </div>
                    </div>
                  ))}
              </Card>
            </section>
          ))}
          {!more && rows.length > 8 && (
            <Btn variant="subtle" className="w-full" onClick={() => setMore(true)}>
              더 보기
            </Btn>
          )}
        </div>
      </div>

      <Sheet
        open={adjust}
        onClose={() => setAdjust(false)}
        title="포인트 조정"
        footer={
          <div className="flex gap-2">
            <Btn variant="subtle" size="lg" className="flex-1" onClick={() => setAdjust(false)}>
              취소
            </Btn>
            <Btn
              size="lg"
              className="flex-1"
              disabled={!reason.trim() || !!overText(reason, 30)}
              onClick={async () => {
                const ok = await app.adjustPoints(sign === 'plus' ? amt : -amt, reason.trim(), visible)
                if (!ok) return
                setAdjust(false)
                setReason('')
                ctx.toast('포인트를 조정했어요')
              }}
            >
              저장
            </Btn>
          </div>
        }
      >
        <div className="space-y-5">
          <Segmented
            value={sign}
            onChange={setSign}
            options={[
              { v: 'plus', l: '더하기' },
              { v: 'minus', l: '빼기' },
            ]}
          />
          <div>
            <Label required>포인트</Label>
            <Stepper value={amt} min={1} max={100} onChange={setAmt} unit="포인트" />
          </div>
          <div>
            <Label required>사유</Label>
            <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="예: 동생을 도와줘서" className={cx(inputCls, overText(reason, 30) && inputErrCls)} />
            <FieldError>{overText(reason, 30)}</FieldError>
          </div>
          {sign === 'plus' ? (
            <label className="t-body flex items-center gap-2 text-gray-800">
              <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} className="h-5 w-5 accent-[#1E6FB8]" /> 아이에게 보여 주기
            </label>
          ) : (
            amt > app.available && (
              <p className="t-caption flex items-start gap-1.5 rounded-[12px] bg-warn-bg px-3 py-2.5 text-warn-text">
                <HelpCircle size={16} className="mt-0.5 shrink-0" /> 갚을 포인트 {amt - app.available}개가 생겨요. 아이 화면에는 보이지 않아요.
              </p>
            )
          )}
        </div>
      </Sheet>
    </>
  )
}

/* ---------- SCR-014 알림 ---------- */
export function Notifications({ ctx }: { ctx: PCtx }) {
  const app = useApp()
  return (
    <>
      <PHeader
        title="알림"
        onBack={ctx.back}
        bell={false}
        right={
          <Btn variant="ghost" size="sm" onClick={app.markNotisRead}>
            모두 읽음
          </Btn>
        }
      />
      <div className="no-scrollbar flex-1 overflow-y-auto bg-white">
        {app.notis.length === 0 && <p className="t-body py-16 text-center text-gray-600">새 알림이 없어요</p>}
        <ul className="divide-y divide-gray-200">
          {app.notis.map((n) => (
            <li key={n.id}>
              <button
                onClick={() => {
                  app.markNotisRead()
                  if (n.to === 'exchange') ctx.nav({ id: 'rewards', tab: 'exchange' })
                  else if (n.to === 'bonus') ctx.nav({ id: 'rewards', tab: 'bonus' })
                  else ctx.nav({ id: 'more' })
                }}
                className={cx('flex w-full gap-3 px-4 py-4 text-left hover:bg-gray-50', n.unread && 'bg-sky-50/50')}
              >
                <span className={cx('mt-2 h-2 w-2 shrink-0 rounded-full', n.unread ? 'bg-sky-700' : 'bg-transparent')} aria-label={n.unread ? '읽지 않음' : undefined} />
                <div>
                  <p className={cx('t-body text-gray-800', n.unread && 'font-semibold')}>{n.text}</p>
                  <p className="t-caption tnum mt-0.5 text-gray-600">{n.time}</p>
                </div>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </>
  )
}
