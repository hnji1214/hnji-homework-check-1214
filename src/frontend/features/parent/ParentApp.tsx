"use client"
import { useCallback, useEffect, useRef, useState } from 'react'
import { BarChart2, CalendarDays, Gift, Home as HomeIcon, Menu } from 'lucide-react'
import { PullIndicator, usePullRefresh } from '../shared/usePullRefresh'
import { HeartRain } from '../shared/Burst'
import { useApp } from '../store'
import { Toast, cx } from '../shared/ui'
import type { CheerTarget, PCtx, PScreen } from './pui'
import Home from './Home'
import { Calendar, Checks, HomeworkForm } from './Plan'
import Rewards from './Rewards'
import { Family, Notifications, Points, Report } from './Others'
import { IntakeHistory, IntakeSettings } from './Intake'
import { CheerSheet } from './sheets'
import AuthFlow from './Auth'
import { DialogProvider } from './Dialog'

const TABS = [
  { id: 'home', label: '홈', icon: HomeIcon },
  { id: 'calendar', label: '계획', icon: CalendarDays },
  { id: 'rewards', label: '보상', icon: Gift },
  { id: 'report', label: '리포트', icon: BarChart2 },
  { id: 'more', label: '더보기', icon: Menu },
] as const

export default function ParentApp({ inviteCode }: { inviteCode?: string } = {}) {
  const app = useApp()
  const [stack, setStack] = useState<PScreen[]>([{ id: 'home' }])
  const [toast, setToast] = useState<string | null>(null)
  const [cheer, setCheer] = useState<CheerTarget | null>(null)
  const [hearts, setHearts] = useState(0)
  const mainRef = useRef<HTMLDivElement>(null)
  const pullRef = useRef<HTMLDivElement>(null)
  const screen = stack[stack.length - 1]
  const { pull, refreshing } = usePullRefresh(pullRef, () => app.reloadParent(), app.parentAuth === 'in' && screen.id !== 'homework')
  const clearToast = useCallback(() => setToast(null), [])

  const ctx: PCtx = {
    nav: (s) => {
      const isTab = ['home', 'calendar', 'rewards', 'report', 'more'].includes(s.id)
      setStack((st) => (isTab ? [s] : [...st, s]))
      mainRef.current?.scrollTo({ top: 0 })
    },
    back: () => setStack((st) => (st.length > 1 ? st.slice(0, -1) : st)),
    toast: setToast,
    openCheer: setCheer,
  }

  const pending = app.exchanges.filter((e) => e.status === 'requested').length
  const activeTab =
    screen.id === 'checks' ? 'home' : screen.id === 'homework' ? 'calendar' : ['points', 'notifications', 'intakeHistory', 'intakeSettings'].includes(screen.id) ? stack[0].id : screen.id
  const hideTabs = screen.id === 'homework'

  useEffect(() => {
    if (app.parentAuth === 'in') setStack([{ id: 'home' }])
  }, [app.parentAuth])

  // 처음 열릴 때: 초대 링크면 초대 수락 화면, 아니면 세션을 확인해 화면을 정한다
  const { initParent, openInvite } = app
  useEffect(() => {
    if (inviteCode) openInvite(inviteCode)
    else void initParent()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 서버 오류·알림 문구를 토스트로 보여 준다
  useEffect(() => {
    if (app.notice) setToast(app.notice.text)
  }, [app.notice])

  if (app.parentAuth !== 'in') {
    return (
      <div className="font-parent relative flex h-full flex-col bg-white text-gray-800">
        <AuthFlow toast={setToast} />
        <Toast text={toast} onDone={clearToast} bottom={32} />
      </div>
    )
  }

  return (
    <div className="font-parent relative flex h-full flex-col bg-gray-50 text-gray-800">
      <DialogProvider>
      <PullIndicator pull={pull} refreshing={refreshing} top={56} />
      <div ref={pullRef} className="flex-1 overflow-hidden" style={{ zoom: app.largeText ? 1.125 : 1 }}>
        <div ref={mainRef} className="flex h-full flex-col">
          {screen.id === 'home' && <Home ctx={ctx} />}
          {screen.id === 'calendar' && <Calendar ctx={ctx} />}
          {screen.id === 'homework' && <HomeworkForm ctx={ctx} date={screen.date} />}
          {screen.id === 'checks' && <Checks ctx={ctx} initialDate={screen.date} />}
          {screen.id === 'rewards' && <Rewards ctx={ctx} tab={screen.tab} />}
          {screen.id === 'report' && <Report ctx={ctx} />}
          {screen.id === 'more' && <Family ctx={ctx} />}
          {screen.id === 'points' && <Points ctx={ctx} />}
          {screen.id === 'intakeHistory' && <IntakeHistory ctx={ctx} />}
          {screen.id === 'intakeSettings' && <IntakeSettings ctx={ctx} />}
          {screen.id === 'notifications' && <Notifications ctx={ctx} />}
        </div>
      </div>

      {!hideTabs && (
        <nav className="flex h-[84px] shrink-0 items-start border-t border-gray-200 bg-white px-1 pt-1.5" aria-label="보호자 메뉴">
          {TABS.map((t) => {
            const active = activeTab === t.id
            const Icon = t.icon
            return (
              <button
                key={t.id}
                onClick={() => ctx.nav(t.id === 'rewards' ? { id: 'rewards', tab: 'exchange' } : ({ id: t.id } as PScreen))}
                aria-current={active ? 'page' : undefined}
                className={cx('relative flex h-14 flex-1 flex-col items-center justify-center gap-1', active ? 'text-sky-700' : 'text-gray-500')}
              >
                <span className="relative">
                  <Icon size={24} strokeWidth={active ? 2.4 : 2} />
                  {t.id === 'rewards' && pending > 0 && (
                    <span className="t-badge absolute -top-1.5 -right-2.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-sky-700 px-1 text-white">{pending}</span>
                  )}
                </span>
                <span className={cx('t-caption text-[13px]', active && 'font-semibold')}>{t.label}</span>
              </button>
            )
          })}
        </nav>
      )}

      <CheerSheet target={cheer} onClose={() => setCheer(null)} onSent={() => {
          setHearts(Date.now())
          setTimeout(() => setHearts(0), 1900)
          ctx.toast(`칭찬을 보냈어요. ${app.child.name} 화면에 바로 보여요`)
        }} />
      {hearts > 0 && <HeartRain key={hearts} />}
      <Toast text={toast} onDone={clearToast} bottom={hideTabs ? 32 : 100} />
      </DialogProvider>
    </div>
  )
}
