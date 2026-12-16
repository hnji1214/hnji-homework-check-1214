"use client"
import { useState } from 'react'
import { ChevronRight, Copy, HelpCircle, Laptop, Link2, LogOut, Plus, Share2, Tablet, Type } from 'lucide-react'
import { useApp } from '../store'
import { AVATARS, Avatar } from '../shared/avatars'
import { BONUS_HISTORY, SUBJECTS, SUBJECT_ORDER, WEEK, WEEKLY_RATES, mdShort, type LedgerType } from '../data'
import { Laurel, Sheet, StarShape, SubjectIcon, Switch, cx } from '../shared/ui'
import { Btn, Card, Chip, Label, PHeader, SectionHead, Segmented, Stepper, inputCls, type PCtx } from './pui'

/* ---------- SCR-010 리포트 ---------- */
const PERIODS = ['이번 주', '지난주', '이번 달', '지난달'] as const
const STATIC_PERIOD: Record<string, { rate: number; done: number; total: number; ex: number; subjects: [string, number, number][]; got: number; used: number }> = {
  지난주: { rate: 92, done: 12, total: 13, ex: 1, subjects: [['math', 4, 4], ['korean', 3, 3], ['english', 2, 3], ['reading', 3, 3]], got: 25, used: 10 },
  '이번 달': { rate: 84, done: 21, total: 25, ex: 2, subjects: [['math', 7, 8], ['korean', 5, 6], ['english', 4, 5], ['reading', 5, 6]], got: 43, used: 10 },
  지난달: { rate: 89.5, done: 51, total: 57, ex: 3, subjects: [['math', 18, 20], ['korean', 12, 15], ['english', 9, 15], ['reading', 12, 12]], got: 61, used: 40 },
}

export function Report({ ctx }: { ctx: PCtx }) {
  const app = useApp()
  const [period, setPeriod] = useState<(typeof PERIODS)[number]>('이번 주')
  const live = period === '이번 주'
  const weekItems = app.homework.filter((h) => WEEK.includes(h.date) && !h.excluded)
  const data = live
    ? {
        rate: app.week.rate,
        done: app.week.done,
        total: app.week.total,
        ex: app.week.excluded,
        subjects: SUBJECT_ORDER.map((s) => {
          const it = weekItems.filter((h) => h.subject === s)
          return [s, it.filter((h) => h.done).length, it.length] as [string, number, number]
        }).filter(([, , t]) => t > 0),
        got: app.ledger.filter((l) => WEEK.includes(l.date) && l.delta > 0).reduce((s, l) => s + l.delta, 0),
        used: -app.ledger.filter((l) => WEEK.includes(l.date) && l.type === 'spend').reduce((s, l) => s + l.delta, 0),
      }
    : STATIC_PERIOD[period]

  const rates = [...WEEKLY_RATES, { label: '1/11', rate: app.week.rate }]
  const W = 320,
    H = 170,
    pl = 28,
    pr = 12,
    pt = 22,
    pb = 24
  const x = (i: number) => pl + (i * (W - pl - pr)) / (rates.length - 1)
  const y = (v: number) => pt + ((100 - v) * (H - pt - pb)) / 60 - 0
  const yc = (v: number) => y(Math.max(40, v))
  const line = rates.map((r, i) => `${i ? 'L' : 'M'}${x(i)},${yc(r.rate)}`).join(' ')
  const area = `${line} L${x(rates.length - 1)},${H - pb} L${x(0)},${H - pb} Z`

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
              {app.streak}일
            </p>
            <p className="t-caption text-gray-600">최고 기록 12일</p>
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
            {BONUS_HISTORY.slice(0, 2).map((b) => (
              <p key={b.range} className="t-body flex justify-between text-gray-800">
                <span className="tnum">{b.range}</span>
                <span className={b.achieved ? 'font-semibold text-done-text' : 'text-gray-600'}>{b.achieved ? `달성 +${b.points}` : '미달성'}</span>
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
export function Family({ ctx }: { ctx: PCtx }) {
  const app = useApp()
  const [invite, setInvite] = useState(false)
  const Row = ({ icon, label, onClick, right }: { icon: React.ReactNode; label: string; onClick?: () => void; right?: React.ReactNode }) => (
    <div onClick={onClick} className={cx('flex min-h-14 items-center gap-3 px-4', onClick && 'cursor-pointer hover:bg-gray-50')}>
      <span className="text-gray-600">{icon}</span>
      <span className="t-body flex-1 text-gray-800">{label}</span>
      {right ?? (onClick && <ChevronRight size={20} className="text-gray-400" />)}
    </div>
  )
  return (
    <>
      <PHeader title="가족 관리" nav={ctx.nav} />
      <div className="no-scrollbar flex-1 space-y-5 overflow-y-auto px-4 py-4 pb-8">
        <section>
          <SectionHead title="아이" />
          <Card className="flex items-center gap-3">
            <Avatar k={app.child.avatar} size={52} />
            <div className="flex-1">
              <p className="t-strong text-gray-800">{app.child.name}</p>
              <p className="t-caption text-gray-600">{AVATARS.find((a) => a.key === app.child.avatar)?.name} 아바타 · PIN 설정됨</p>
            </div>
            <Btn variant="subtle" size="sm" onClick={() => ctx.toast('아이 정보 수정 시트가 열려요')}>
              수정
            </Btn>
            <Btn variant="subtle" size="sm" onClick={() => ctx.toast('PIN 바꾸기 시트가 열려요')}>
              PIN 바꾸기
            </Btn>
          </Card>
        </section>

        <section>
          <SectionHead title="아이 기기" />
          <Card className="divide-y divide-gray-200 p-0">
            <Row icon={<Tablet size={22} />} label="거실 태블릿 · 오늘 사용" right={<Btn variant="ghost" size="sm" className="text-gray-600" onClick={() => app.setMode('kid')}>아이 화면 열기</Btn>} />
            <Row icon={<Laptop size={22} />} label="이 기기를 아이 기기로 연결" onClick={() => ctx.toast('이 기기에서 보호자 로그인이 풀려요')} />
          </Card>
        </section>

        <section>
          <SectionHead title="보호자" />
          <Card className="divide-y divide-gray-200 p-0">
            {[
              { n: '엄마 (나)', s: '소유자' },
              { n: '아빠', s: 'd***@gmail.com' },
              { n: '할머니', s: 'g***@naver.com' },
            ].map((g, i) => (
              <div key={g.n} className="flex min-h-14 items-center gap-3 px-4">
                <span className="t-strong flex h-9 w-9 items-center justify-center rounded-full bg-sky-50 text-sky-700">{g.n[0]}</span>
                <div className="flex-1">
                  <p className="t-body text-gray-800">{g.n}</p>
                  <p className="t-caption text-gray-600">{g.s}</p>
                </div>
                {i > 0 && (
                  <Btn variant="ghost" size="sm" className="text-gray-600">
                    내보내기
                  </Btn>
                )}
              </div>
            ))}
            <button onClick={() => setInvite(true)} className="t-strong flex min-h-14 w-full items-center gap-2 px-4 text-sky-700 hover:bg-sky-50">
              <Plus size={20} /> 가족 초대하기
            </button>
          </Card>
          <p className="t-caption mt-2 px-1 text-gray-600">기다리는 초대: 이모 (1/20까지)</p>
        </section>

        <section>
          <SectionHead title="설정" />
          <Card className="divide-y divide-gray-200 p-0">
            <Row icon={<StarShape size={22} fill="#fff" stroke="#4B5563" strokeWidth={2} />} label="포인트 내역" onClick={() => ctx.nav({ id: 'points' })} />
            <Row icon={<Type size={22} />} label="큰 글씨 모드" right={<Switch on={app.largeText} onChange={app.setLargeText} label="큰 글씨 모드" />} />
            <Row icon={<Link2 size={22} />} label="과목 관리" onClick={() => ctx.toast('과목 추가·숨기기·순서 바꾸기')} />
            <Row icon={<LogOut size={22} />} label="로그아웃" onClick={() => app.setParentAuth('login')} />
          </Card>
        </section>
        <button className="t-caption mx-auto block py-2 text-gray-500">가족 삭제</button>
      </div>

      <Sheet
        open={invite}
        onClose={() => setInvite(false)}
        title="가족 초대"
        footer={
          <div className="flex gap-2">
            <Btn
              variant="secondary"
              size="lg"
              className="flex-1"
              onClick={() => {
                setInvite(false)
                ctx.toast('링크를 복사했어요')
              }}
            >
              <Copy size={18} /> 링크 복사
            </Btn>
            <Btn size="lg" className="flex-1" onClick={() => setInvite(false)}>
              <Share2 size={18} /> 공유하기
            </Btn>
          </div>
        }
      >
        <Label>부를 이름 (선택)</Label>
        <input className={inputCls} placeholder="예: 할아버지" />
        <div className="t-body mt-4 rounded-[12px] bg-gray-50 px-4 py-3 text-gray-800">
          hw.family/invite/<b>K7Q2-M9</b>
          <p className="t-caption mt-0.5 text-gray-600">1월 21일까지 쓸 수 있어요</p>
        </div>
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
              disabled={!reason.trim()}
              onClick={() => {
                app.adjustPoints(sign === 'plus' ? amt : -amt, reason.trim(), visible)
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
            <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="예: 동생을 도와줘서" className={inputCls} />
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
