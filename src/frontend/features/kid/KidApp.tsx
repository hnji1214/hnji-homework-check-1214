"use client"
import { useCallback, useContext, useEffect, useRef, useState } from 'react'
import { Bell, BookOpen, Gift, LogOut, Sun, Volume2, VolumeX } from 'lucide-react'
import { useApp } from '../store'
import { ScaleContext } from '../shared/frame'
import { Mascot, StarShape, Toast, cx } from '../shared/ui'
import { Avatar } from '../shared/avatars'
import { MoodFace } from '../shared/MoodFace'
import { MoodSheet } from './MoodCard'
import { Burst, Confetti } from '../shared/Burst'
import { PullIndicator, usePullRefresh } from '../shared/usePullRefresh'
import { haptic, playSound, setSoundOn, soundOn } from '../shared/fx'
import KidToday from './KidToday'
import KidShop from './KidShop'
import KidLogin from './KidLogin'
import { KidBackBar, KidNews, KidRecords, KidWeekly } from './KidMore'

export type KidScreen = 'today' | 'shop' | 'records' | 'weekly' | 'news'

export default function KidApp() {
  const app = useApp()
  const scale = useContext(ScaleContext)
  const [screen, setScreen] = useState<KidScreen>('today')
  const rootRef = useRef<HTMLDivElement>(null)
  const badgeRef = useRef<HTMLButtonElement>(null)
  const mainRef = useRef<HTMLDivElement>(null)
  const [fly, setFly] = useState<{ key: number; x: number; y: number; dx: number; dy: number } | null>(null)
  const [bumpKey, setBumpKey] = useState(0)
  /** 체크·되돌리기 안내. 카드를 덮지 않게 아래 메뉴 위에 자리를 만들어 보여 준다 */
  const [praise, setPraise] = useState<{ id: string; text: string; done: boolean } | null>(null)
  const lastTap = useRef({ seq: 0 })
  const [celebrate, setCelebrate] = useState(false)
  const [burst, setBurst] = useState<{ key: number; x: number; y: number; stars: number } | null>(null)
  const [sound, setSound] = useState(true)
  useEffect(() => setSound(soundOn()), [])
  const [toast, setToast] = useState<string | null>(null)
  const praiseTimer = useRef<number>(0)

  const clearToast = useCallback(() => setToast(null), [])
  const { pull, refreshing } = usePullRefresh(mainRef, () => app.reloadKid(), app.kidAuth === 'in' && screen !== 'news')

  // 처음 열릴 때 세션을 확인한다 (아이 세션 -> 프로필 선택 -> 기기 연결 안내)
  const { initKid } = app
  useEffect(() => {
    void initKid()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // 서버 오류 문구(아이용)를 토스트로 보여 준다
  useEffect(() => {
    if (app.notice) setToast(app.notice.text)
  }, [app.notice])
  const go = (s: KidScreen) => {
    setScreen(s)
    mainRef.current?.scrollTo({ top: 0 })
  }

  useEffect(() => {
    if (!celebrate) return
    const t = setTimeout(() => setCelebrate(false), 3000)
    return () => clearTimeout(t)
  }, [celebrate])

  function onCheck(id: string, el: HTMLElement) {
    const h = app.homework.find((x) => x.id === id)
    if (!h) return
    const checking = !h.done
    const request = app.kidToggle(id) // 화면은 바로 바뀌고, 결과는 서버 응답으로 맞춘다
    const tap = ++lastTap.current.seq
    const say = (text: string, done: boolean, ms: number) => {
      setPraise({ id, text, done })
      clearTimeout(praiseTimer.current)
      praiseTimer.current = window.setTimeout(() => setPraise(null), ms)
      // 안내 자리가 생기면서 누른 카드가 밀려 가려졌으면 다시 보이게 한다
      setTimeout(() => mainRef.current?.querySelector(`[data-hw="${id}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 60)
    }
    if (!checking) {
      playSound('undo') // 해제는 조용히
      setPraise(null)
      void request.then((res) => {
        if (!res.done && tap === lastTap.current.seq) say('괜찮아! 아직 안 한 걸로 바꿨어', false, 3000)
      })
      return
    }
    haptic(12)
    playSound('pop')
    const root = rootRef.current?.getBoundingClientRect()
    const badge = badgeRef.current?.getBoundingClientRect()
    const a = el.getBoundingClientRect()
    if (root && badge) {
      const x = (a.left + a.width / 2 - root.left) / scale
      const y = (a.top + a.height / 2 - root.top) / scale
      const bx = (badge.left + 22 - root.left) / scale
      const by = (badge.top + badge.height / 2 - root.top) / scale
      setFly({ key: Date.now(), x, y, dx: bx - x, dy: by - y })
      setBurst({ key: Date.now(), x, y, stars: h.stars })
      setTimeout(() => setBurst(null), 1000)
      setTimeout(() => {
        setFly(null)
        setBumpKey((k) => k + 1)
      }, 650)
    }
    void request.then((res) => {
      if (!res.done) return // 서버가 받아들이지 않음: 안내는 토스트로 나온다
      if (tap !== lastTap.current.seq) return // 그 사이 다른 것을 눌렀거나 되돌렸다
      // 축하 화면이 덮는 시간만큼 안내를 더 오래 남긴다
      say(res.praise ?? `잘했어! 별 ${h.stars}개 받았어`, true, res.allDone ? 10000 : 6000)
      if (res.allDone)
        setTimeout(() => {
          if (tap !== lastTap.current.seq) return
          setCelebrate(true)
          haptic([30, 40, 30, 40, 60])
          playSound('fanfare')
        }, 700)
    })
  }

  if (app.kidAuth !== 'in') {
    return (
      <div className="font-kid h-full">
        <KidLogin />
      </div>
    )
  }

  const unreadNews = app.news.filter((n) => n.unread).length
  const withHeader = screen === 'today' || screen === 'shop' || screen === 'records'

  return (
    <div ref={rootRef} className="font-kid relative flex h-full flex-col bg-kidbg text-gray-800">
      {withHeader ? (
        <header className="flex h-[72px] shrink-0 items-center gap-3 bg-white px-5">
          <button onClick={() => app.setMoodOpen(true)} aria-label="오늘 기분 고르기" className="relative h-12 w-12 shrink-0 transition-transform active:scale-90">
            {app.todayMood ? (
              <>
                <MoodFace mood={app.todayMood.mood} size={48} />
                <span className="absolute -right-1.5 -bottom-1.5 rounded-full ring-2 ring-white"><Avatar k={app.child.avatar} size={22} /></span>
              </>
            ) : (
              <>
                <Avatar k={app.child.avatar} size={48} />
                <span className="absolute -right-1.5 -bottom-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-kp-500 text-[13px] font-extrabold text-white ring-2 ring-white">?</span>
              </>
            )}
          </button>
          <span className="kid-card flex-1 text-gray-800">{app.child.name}</span>
          <button
            ref={badgeRef}
            onClick={() => go('records')}
            aria-label={`내 별 ${app.available}개`}
            className="kid-label tnum flex h-11 items-center gap-1.5 rounded-full bg-star-100 pr-4 pl-2.5 text-star-700 transition-transform active:scale-95"
          >
            <span key={bumpKey} className={cx('flex items-center gap-1.5', bumpKey > 0 && 'anim-bump')}>
              <StarShape size={26} />
              {app.available}
            </span>
          </button>
          <button
            onClick={() => {
              const next = !sound
              setSound(next)
              setSoundOn(next)
              if (next) playSound('coin')
            }}
            aria-label={sound ? '소리 끄기' : '소리 켜기'}
            aria-pressed={sound}
            className="flex h-14 w-14 items-center justify-center rounded-full text-gray-600 hover:bg-gray-100"
          >
            {sound ? <Volume2 size={28} /> : <VolumeX size={28} />}
          </button>
          <button onClick={() => go('news')} aria-label={`새 소식 ${unreadNews}개`} className="relative flex h-14 w-14 items-center justify-center rounded-full text-gray-800 hover:bg-gray-100">
            <Bell size={30} />
            {unreadNews > 0 && (
              <span className="t-badge absolute top-2 right-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-kp-500 px-1 text-white">
                {unreadNews > 9 ? '9+' : unreadNews}
              </span>
            )}
          </button>
          <button
            onClick={() => {
              setScreen('today')
              void app.kidLogout()
            }}
            className="kid-label flex min-h-14 items-center gap-1.5 rounded-full px-3 text-gray-600 hover:bg-gray-100">
            <LogOut size={26} /> 나가기
          </button>
        </header>
      ) : screen === 'weekly' ? (
        <KidBackBar back="내 기록" title="이번 주 돌아보기" onBack={() => go('records')} />
      ) : (
        <KidBackBar back="오늘" title="새 소식" onBack={() => go('today')} />
      )}

      <PullIndicator pull={pull} refreshing={refreshing} top={withHeader ? 80 : 64} kid />

      <main ref={mainRef} className="no-scrollbar flex-1 overflow-y-auto">
        <div className={cx('mx-auto max-w-[720px] px-6 pt-4 pb-10', screen === 'today' && 'lg:max-w-none')}>
          {screen === 'today' && <KidToday onCheck={onCheck} undoable={praise?.done ? praise.id : null} go={go} />}
          {screen === 'shop' && <KidShop toast={setToast} />}
          {screen === 'records' && <KidRecords go={go} />}
          {screen === 'weekly' && <KidWeekly />}
          {screen === 'news' && <KidNews />}
        </div>
      </main>

      {praise && screen === 'today' && (
        <div role="status" className="anim-fade flex shrink-0 items-center gap-3 bg-gray-800 px-5 py-3 text-white">
          <Mascot size={48} mood={praise.done ? 'cheer' : 'hello'} className={praise.done ? 'anim-wiggle' : undefined} />
          <span className="min-w-0 flex-1 break-keep">
            <span className="kid-card block">{praise.text}</span>
            {praise.done && <span className="kid-body block">잘못 눌렀으면 다시 눌러 봐</span>}
          </span>
        </div>
      )}

      <nav className="flex h-20 shrink-0 items-center justify-around border-t border-kline bg-white px-4" aria-label="아이 메뉴">
        {(
          [
            { id: 'today', label: '오늘', icon: Sun },
            { id: 'shop', label: '상점', icon: Gift },
            { id: 'records', label: '내 기록', icon: BookOpen },
          ] as const
        ).map((t) => {
          const active = screen === t.id || (t.id === 'records' && screen === 'weekly') || (t.id === 'today' && screen === 'news')
          const Icon = t.icon
          return (
            <button
              key={t.id}
              onClick={() => go(t.id)}
              aria-current={active ? 'page' : undefined}
              className={cx(
                'kid-label flex h-14 min-w-[120px] flex-col items-center justify-center gap-0.5 rounded-2xl px-5 text-[14px] transition-colors duration-200',
                active ? 'bg-kp-50 text-kp-600' : 'text-gray-400 hover:bg-gray-50',
              )}
            >
              <Icon size={26} strokeWidth={2.2} /> {t.label}
            </button>
          )
        })}
      </nav>

      {/* 별 날아가기 (LYR-102) */}
      {fly && (
        <span
          key={`fly-${fly.key}`}
          className="pointer-events-none absolute z-50"
          style={
            {
              left: fly.x,
              top: fly.y,
              animation: 'fly 650ms cubic-bezier(0.5, 0, 0.3, 1) forwards',
              '--dx': `${fly.dx}px`,
              '--dy': `${fly.dy}px`,
            } as React.CSSProperties
          }
        >
          <StarShape size={44} stroke="#8A5A00" strokeWidth={1} />
        </span>
      )}

      {burst && <Burst key={`burst-${burst.key}`} x={burst.x} y={burst.y} stars={burst.stars} />}

      {celebrate && (
        <button
          onClick={() => setCelebrate(false)}
          className="anim-fade absolute inset-0 z-50 flex flex-col items-center justify-center gap-6 bg-[rgba(255,249,236,0.94)]"
          aria-label="축하 닫기"
        >
          <Confetti />
          <div className="relative">
            {Array.from({ length: 12 }, (_, i) => {
              const ang = (i / 12) * Math.PI * 2
              const r = 150 + (i % 3) * 30
              return (
                <span
                  key={i}
                  className="absolute top-1/2 left-1/2"
                  style={
                    {
                      animation: `sparkle 1400ms ${i * 60}ms ease-out both`,
                      '--sx': `${Math.cos(ang) * r}px`,
                      '--sy': `${Math.sin(ang) * r}px`,
                    } as React.CSSProperties
                  }
                >
                  <StarShape size={i % 2 ? 22 : 30} stroke="#8A5A00" strokeWidth={1} />
                </span>
              )
            })}
            <Mascot size={180} mood="celebrate" className="anim-jump relative" />
          </div>
          <p className="kid-display text-gray-800">오늘 숙제 다 했다! 대단해!</p>
          <p className="kid-body text-gray-600">누르면 닫혀</p>
        </button>
      )}

      <MoodSheet />
      <Toast text={toast} onDone={clearToast} kid bottom={100} />
    </div>
  )
}
