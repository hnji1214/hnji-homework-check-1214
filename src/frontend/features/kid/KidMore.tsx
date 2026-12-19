"use client"
import { useEffect, useState } from 'react'
import { http } from '@/lib/client/api'
import { ChevronLeft, ChevronRight, Gift, Heart, PencilLine, Star } from 'lucide-react'
import { useApp } from '../store'
import { SUBJECTS, TODAY, WEEK, addDays, dayNum, md, mdShort, subjectKeyOf, wd, type NewsKind } from '../data'
import { Laurel, Mascot, RewardIcon, StarShape, SubjectIcon, cx } from '../shared/ui'
import { KidButton, KidSection, kidSubject } from './parts'
import type { KidScreen } from './KidApp'

export function KidRecords({ go }: { go: (s: KidScreen) => void }) {
  const { streak, exchanges, allRewards, kidHistory } = useApp()
  const [more, setMore] = useState(false)
  const history = kidHistory
  const shown = more ? history : history.slice(0, 6)

  return (
    <div className="space-y-8">
      <section className="space-y-4">
        <div className="flex items-center gap-4 rounded-[28px] bg-gradient-to-br from-kp-100 to-kp-50 px-6 py-5">
          <Laurel size={64} />
          <p className="kid-title text-gray-800">{streak > 0 ? `${streak}일 동안 쭉 숙제를 다 했어!` : '오늘 숙제를 다 하면 첫째 날이야!'}</p>
        </div>
        <button
          onClick={() => go('weekly')}
          className="flex min-h-16 w-full items-center gap-4 rounded-[28px] bg-kcard px-5 py-4 text-left transition-transform active:scale-[0.98]"
        >
          <Mascot size={48} mood="cheer" />
          <span className="kid-card flex-1 text-gray-800">이번 주 돌아보기 보러 가기</span>
          <ChevronRight size={28} className="text-gray-600" />
        </button>
      </section>

      <KidSection title="내가 바꾼 것">
        <div className="divide-y divide-kline rounded-[28px] bg-kcard px-5">
          {exchanges.slice(0, 10).map((e) => {
            const r = allRewards.find((x) => x.id === e.rewardId)
            if (!r) return null
            const status =
              e.status === 'requested'
                ? { t: '엄마 아빠에게 물어보는 중', c: 'text-kp-600' }
                : e.status === 'approved'
                  ? { t: '곧 받을 수 있어!', c: 'text-done-text' }
                  : e.status === 'delivered'
                    ? { t: `받았어! (${e.handledAt})`, c: 'text-done-text' }
                    : { t: '다음에 하자고 했어', c: 'text-gray-600' }
            return (
              <div key={e.id} className="flex items-center gap-4 py-4">
                <RewardIcon icon={r.icon} size={52} />
                <div className="min-w-0 flex-1">
                  <p className="kid-card text-gray-800">{r.name}</p>
                  {e.status === 'rejected' && e.note && <p className="kid-body text-gray-600">"{e.note}"</p>}
                </div>
                <span className={cx('kid-label text-right', status.c)}>{status.t}</span>
              </div>
            )
          })}
        </div>
      </KidSection>

      <KidSection title="별 이야기">
        {history.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-8 text-center">
            <Mascot size={96} mood="rest" />
            <p className="kid-card text-gray-800">아직 기록이 없어. 오늘 숙제부터 해 볼까?</p>
          </div>
        ) : (
          <div className="rounded-[28px] bg-kcard px-5">
            <ul className="divide-y divide-kline">
              {shown.map((l) => (
                <li key={l.id} className="flex items-center gap-4 py-4">
                  <span className="kid-body tnum w-12 shrink-0 text-gray-600">{mdShort(l.date)}</span>
                  <span className="kid-body flex-1 text-gray-800">{l.text}</span>
                  {l.stars > 0 ? (
                    <span className="kid-label tnum flex items-center gap-1 text-star-700">
                      <StarShape size={18} stroke="#8A5A00" strokeWidth={1.2} />+{l.stars}
                    </span>
                  ) : (
                    <span className="kid-label tnum text-gray-600">{l.stars}</span>
                  )}
                </li>
              ))}
            </ul>
            {!more && history.length > 6 && (
              <div className="border-t border-gray-200 py-3 text-center">
                <KidButton variant="ghost" onClick={() => setMore(true)}>
                  더 보기
                </KidButton>
              </div>
            )}
          </div>
        )}
      </KidSection>
    </div>
  )
}

export function KidBackBar({ back, title, onBack }: { back: string; title: string; onBack: () => void }) {
  return (
    <div className="relative flex h-[72px] shrink-0 items-center justify-center bg-white px-4">
      <button onClick={onBack} className="kid-label absolute left-4 flex min-h-14 items-center gap-1 rounded-full pr-4 pl-2 text-gray-600 hover:bg-gray-100">
        <ChevronLeft size={32} /> {back}
      </button>
      <h1 className="kid-title text-gray-800">{title}</h1>
    </div>
  )
}

type WeeklyData = {
  weekStart: string
  weekEnd: string
  doneCount: number
  starsEarned: number
  days: { date: string; state: 'full' | 'half' | 'empty' }[]
  bySubject: { name: string; doneCount: number }[]
  cheers: { message: string; authorName: string }[]
  hasPrevious: boolean
}

export function KidWeekly() {
  const { say, available } = useApp()
  const [offset, setOffset] = useState(0)
  const isCurrent = offset === 0
  const when = isCurrent ? '이번 주' : '이 주'
  const days = WEEK.map((d) => addDays(d, offset * 7))
  const [data, setData] = useState<WeeklyData | null>(null)

  useEffect(() => {
    let alive = true
    setData(null)
    http
      .get<WeeklyData>(`/api/child/weekly-review?weekStart=${days[0]}`)
      .then((d) => alive && setData(d))
      .catch(() => {
        if (!alive) return
        say('앗, 그 주는 볼 수 없어. 다시 해 볼까?')
        setOffset(0)
      })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offset])

  const done = data?.doneCount ?? 0
  const stars = data?.starsEarned ?? 0
  const cheers = (data?.cheers ?? []).map((c) => ({ from: c.authorName, text: c.message }))
  const stateOf = (d: string) => data?.days.find((x) => x.date === d)?.state ?? 'empty'
  const bySubject = (data?.bySubject ?? []).map((b) => [subjectKeyOf({ name: b.name }), b.doneCount] as [string, number])

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-center gap-2">
        <button
          onClick={() => setOffset((o) => o - 1)}
          disabled={!data?.hasPrevious}
          aria-label="지난주"
          className="flex h-14 w-14 items-center justify-center rounded-full text-gray-600 hover:bg-white disabled:opacity-30"
        >
          <ChevronLeft size={30} />
        </button>
        <span className="kid-card tnum min-w-[200px] text-center text-gray-800">
          {md(days[0])} ~ {dayNum(days[6])}일
        </span>
        <button
          onClick={() => setOffset((o) => o + 1)}
          disabled={isCurrent}
          aria-label="다음 주"
          className="flex h-14 w-14 items-center justify-center rounded-full text-gray-600 hover:bg-white disabled:opacity-30"
        >
          <ChevronRight size={30} />
        </button>
      </div>

      <section className="rounded-[28px] bg-kcard p-5">
        <div className="grid grid-cols-7 gap-2">
          {days.map((d) => (
            <div key={d} className="flex flex-col items-center gap-2">
              <span className={cx('kid-label', d === TODAY ? 'text-gray-800' : 'text-gray-600')}>{wd(d)}</span>
              <span
                className={cx('kid-label tnum flex h-10 w-10 items-center justify-center rounded-full', d === TODAY ? 'bg-kp-500 font-extrabold text-white' : 'text-gray-600')}
                aria-current={d === TODAY ? 'date' : undefined}
              >
                {dayNum(d)}
              </span>
              <StarShape size={52} variant={stateOf(d)} stroke="#8A5A00" strokeWidth={1} />
            </div>
          ))}
        </div>
      </section>

      <section className="flex flex-col items-center gap-2 rounded-[28px] bg-gradient-to-br from-kp-100 to-kp-50 px-6 py-7 text-center">
        <Mascot size={96} mood="celebrate" />
        <p className="kid-display text-gray-800">{when} 숙제 {done}개 해냈어!</p>
        <p className="kid-body text-gray-800">
          별 {stars}개 모으고, 칭찬 {cheers.length}개 받았어
        </p>
      </section>

      <div className="grid grid-cols-3 gap-4">
        {[
          { l: '해낸 숙제', v: done },
          { l: `${when}에 모은 별`, v: stars },
          { l: '받은 칭찬', v: cheers.length },
        ].map((s) => (
          <div key={s.l} className="rounded-[28px] bg-kcard p-5 text-center">
            <p className="kid-body text-gray-600">{s.l}</p>
            <p className="kid-display tnum text-gray-800">{s.v}</p>
          </div>
        ))}
      </div>

      {/* 홈의 '내 별'(지금 가진 별)과 숫자가 다른 이유 */}
      <section className="flex items-center gap-4 rounded-[28px] bg-star-100 p-5">
        <StarShape size={44} className="shrink-0" />
        <div className="break-keep">
          <p className="kid-card text-star-ink">지금 내 별은 {available}개야</p>
          <p className="kid-body text-gray-800">
            {when}에 모은 별은 {when}에 받은 별에서 쓴 별을 뺀 거야.
            {data && stars !== available && (isCurrent ? ' 내 별에는 지난주까지 모아 둔 별도 들어 있어서 숫자가 달라!' : ' 내 별은 다른 주에 모은 별까지 다 센 거라서 숫자가 달라!')}
          </p>
        </div>
      </section>

      <KidSection title="이런 숙제를 해냈어">
        <div className="flex flex-wrap gap-3">
          {bySubject.map(([s, n]) => {
            const sub = SUBJECTS[s as keyof typeof SUBJECTS]
            return (
              <span key={s} className="kid-label flex h-14 items-center gap-2 rounded-full bg-kcard pr-5 pl-2" style={{ color: sub.fg }}>
                <SubjectIcon subject={s as keyof typeof SUBJECTS} size={40} />
                {kidSubject(s as keyof typeof SUBJECTS)} <span className="tnum text-gray-800">{n}</span>
              </span>
            )
          })}
        </div>
      </KidSection>

      <KidSection title="받은 칭찬">
        <div className="space-y-3">
          {cheers.map((c, i) => (
            <div key={i} className="kid-body flex gap-3 rounded-[16px] bg-kcard px-5 py-4 text-gray-800">
              <Heart size={22} className="mt-[3px] shrink-0 text-[#B5316F]" fill="#B5316F" />
              <span>
                <b className="font-bold">{c.from}:</b> {c.text}
              </span>
            </div>
          ))}
        </div>
      </KidSection>
    </div>
  )
}

const NEWS_ICON: Record<NewsKind, { icon: typeof Heart; fg: string; bg: string }> = {
  heart: { icon: Heart, fg: '#B5316F', bg: '#FCE6F0' },
  gift: { icon: Gift, fg: '#6D3FC0', bg: '#F0E8FC' },
  star: { icon: Star, fg: '#8A5A00', bg: '#FFF4D6' },
  pencil: { icon: PencilLine, fg: '#1E6FB8', bg: '#E3F1FC' },
}

export function KidNews() {
  const { news, markNewsRead } = useApp()
  const [unreadIds] = useState(() => new Set(news.filter((n) => n.unread).map((n) => n.id)))
  useEffect(() => {
    markNewsRead()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (news.length === 0)
    return (
      <div className="flex flex-col items-center gap-3 py-16 text-center">
        <Mascot size={96} mood="rest" />
        <p className="kid-card text-gray-800">새 소식이 없어</p>
      </div>
    )

  return (
    <ul className="space-y-3">
      {news.map((n) => {
        const ic = NEWS_ICON[n.kind]
        const Icon = ic.icon
        return (
          <li key={n.id} className={cx('flex items-center gap-4 rounded-[28px] p-5', unreadIds.has(n.id) ? 'bg-kcard ring-2 ring-kp-500' : 'bg-kcard')}>
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full" style={{ background: ic.bg }}>
              <Icon size={30} color={ic.fg} fill={n.kind === 'heart' || n.kind === 'star' ? ic.fg : 'none'} />
            </span>
            <div className="flex-1">
              <p className="kid-card text-gray-800">{n.text}</p>
              {n.sub && <p className="kid-body text-gray-600">{n.sub}</p>}
            </div>
            {unreadIds.has(n.id) && <span className="kid-label rounded-full bg-kp-500 px-3 py-1 text-white">새 소식</span>}
          </li>
        )
      })}
    </ul>
  )
}
