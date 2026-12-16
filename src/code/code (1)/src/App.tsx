import { BatteryFull, Smartphone, Tablet, Wifi, Signal } from 'lucide-react'
import { AppProvider, useApp, type Mode } from './store'
import { DeviceFrame } from './shared/frame'
import { Mascot, cx } from './shared/ui'
import ParentApp from './parent/ParentApp'
import KidApp from './kid/KidApp'

function StatusBar({ tall }: { tall?: boolean }) {
  return (
    <div className={cx('flex shrink-0 items-center justify-between bg-white px-7 font-parent text-gray-800', tall ? 'h-11 pt-1' : 'h-6 px-5')}>
      <span className={cx('tnum font-semibold', tall ? 'text-[15px]' : 'text-[12px]')}>9:41</span>
      <span className="flex items-center gap-1.5">
        <Signal size={tall ? 16 : 13} strokeWidth={2.5} />
        <Wifi size={tall ? 16 : 13} strokeWidth={2.5} />
        <BatteryFull size={tall ? 22 : 18} strokeWidth={2} />
      </span>
    </div>
  )
}

function ModeSwitch() {
  const { mode, setMode, exchanges, news } = useApp()
  const pending = exchanges.filter((e) => e.status === 'requested').length
  const kidNews = news.filter((n) => n.unread).length
  const opts: { v: Mode; label: string; sub: string; icon: typeof Smartphone; badge: number }[] = [
    { v: 'parent', label: '엄마 모드', sub: '보호자 · 휴대폰', icon: Smartphone, badge: pending },
    { v: 'kid', label: '아이 모드', sub: '민지 · 태블릿', icon: Tablet, badge: kidNews },
  ]
  return (
    <div className="flex rounded-[16px] bg-gray-100 p-1" role="tablist" aria-label="화면 모드">
      {opts.map((o) => {
        const on = mode === o.v
        const Icon = o.icon
        return (
          <button
            key={o.v}
            role="tab"
            aria-selected={on}
            onClick={() => setMode(o.v)}
            className={cx(
              'relative flex h-12 items-center gap-2.5 rounded-[12px] pr-5 pl-4 transition-all duration-200',
              on ? (o.v === 'parent' ? 'bg-sky-700 text-white shadow-card' : 'bg-star-500 text-star-ink shadow-card') : 'text-gray-600 hover:text-gray-800',
            )}
          >
            <Icon size={20} strokeWidth={2.2} />
            <span className="flex flex-col items-start leading-tight">
              <span className="text-[15px] font-bold">{o.label}</span>
              <span className={cx('text-[11px] font-medium', on ? 'opacity-80' : 'text-gray-500')}>{o.sub}</span>
            </span>
            {!on && o.badge > 0 && (
              <span className="t-badge absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-sky-700 px-1 text-white">{o.badge}</span>
            )}
          </button>
        )
      })}
    </div>
  )
}

function Shell() {
  const { mode, kidPin, parentAuth } = useApp()
  return (
    <div className="flex h-screen flex-col bg-[#E9EDF2] font-parent" lang="ko">
      <header className="relative z-10 flex h-[72px] shrink-0 items-center gap-4 border-b border-gray-200 bg-white px-5">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <Mascot size={36} />
          <div className="min-w-0">
            <p className="truncate font-kid text-[17px] font-extrabold text-gray-800">우리집 숙제 체크</p>
            <p className="truncate text-[12px] text-gray-500">Hi-Fi 디자인 시안 · v1.0</p>
          </div>
        </div>
        <ModeSwitch />
        <div className="hidden min-w-0 flex-1 justify-end text-right text-[13px] text-gray-600 md:flex">
          {mode === 'kid' ? (
            <span>
              시연용 아이 PIN <b className="tnum rounded-md bg-star-100 px-1.5 py-0.5 font-bold text-star-ink">{kidPin}</b>
            </span>
          ) : parentAuth !== 'in' ? (
            <span className="max-w-[280px]">시연: 아무 이메일 + 비밀번호 8자 이상이면 로그인돼요</span>
          ) : (
            <span className="max-w-[260px]">체크 수정·칭찬·승인이 아이 화면에 바로 반영돼요</span>
          )}
        </div>
      </header>
      <main
        className="min-h-0 flex-1"
        style={{ backgroundImage: 'radial-gradient(circle, rgba(31,41,55,0.07) 1px, transparent 1px)', backgroundSize: '20px 20px' }}
      >
        {mode === 'parent' ? (
          <DeviceFrame key="parent" width={375} height={812} kind="phone">
            <div className="flex h-full flex-col">
              <StatusBar tall />
              <div className="relative min-h-0 flex-1">
                <ParentApp />
              </div>
            </div>
          </DeviceFrame>
        ) : (
          <DeviceFrame key="kid" width={768} height={1024} kind="tablet">
            <div className="flex h-full flex-col">
              <StatusBar />
              <div className="relative min-h-0 flex-1">
                <KidApp />
              </div>
            </div>
          </DeviceFrame>
        )}
      </main>
    </div>
  )
}

export default function App() {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  )
}
