'use client'
import { useEffect, useRef, useState, type RefObject } from 'react'
import { Loader2, ArrowDown } from 'lucide-react'

const TRIGGER = 64

/** 가까운 세로 스크롤 영역 찾기 (없으면 null) */
function scrollerOf(target: EventTarget | null, root: HTMLElement): HTMLElement | null {
  let el = target instanceof HTMLElement ? target : null
  while (el && el !== root.parentElement) {
    const oy = getComputedStyle(el).overflowY
    if ((oy === 'auto' || oy === 'scroll') && el.scrollHeight > el.clientHeight) return el
    el = el.parentElement
  }
  return null
}

/**
 * 화면을 위에서 아래로 잡아당겼다 놓으면 새로고침한다.
 * 맨 위에 있을 때만 동작하고, 시트·입력창 위에서는 동작하지 않는다.
 */
export function usePullRefresh(ref: RefObject<HTMLElement | null>, onRefresh: () => Promise<unknown>, enabled = true) {
  const [pull, setPull] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const fn = useRef(onRefresh)
  fn.current = onRefresh
  const st = useRef({ y: 0, active: false, dist: 0, busy: false })

  useEffect(() => {
    const root = ref.current
    if (!root || !enabled) return
    const s = st.current

    const start = (e: TouchEvent) => {
      if (s.busy || e.touches.length !== 1) return
      const t = e.target as HTMLElement | null
      if (t?.closest('[role="dialog"], input, textarea, select')) return
      const sc = scrollerOf(t, root)
      if (sc && sc.scrollTop > 0) return
      s.active = true
      s.y = e.touches[0].clientY
      s.dist = 0
    }
    const move = (e: TouchEvent) => {
      if (!s.active) return
      const dy = e.touches[0].clientY - s.y
      if (dy <= 0) {
        s.dist = 0
        setPull(0)
        return
      }
      s.dist = Math.min(110, dy * 0.5)
      setPull(s.dist)
      if (dy > 8 && e.cancelable) e.preventDefault()
    }
    const end = async () => {
      if (!s.active) return
      s.active = false
      if (s.dist >= TRIGGER) {
        s.busy = true
        setRefreshing(true)
        setPull(TRIGGER)
        try {
          await fn.current()
        } catch {
          /* 실패 안내는 각 화면의 오류 표시가 맡는다 */
        }
        await new Promise((r) => setTimeout(r, 300))
        s.busy = false
        setRefreshing(false)
      }
      s.dist = 0
      setPull(0)
    }

    root.addEventListener('touchstart', start, { passive: true })
    root.addEventListener('touchmove', move, { passive: false })
    root.addEventListener('touchend', end)
    root.addEventListener('touchcancel', end)
    return () => {
      root.removeEventListener('touchstart', start)
      root.removeEventListener('touchmove', move)
      root.removeEventListener('touchend', end)
      root.removeEventListener('touchcancel', end)
    }
  }, [ref, enabled])

  return { pull, refreshing }
}

/** 당기는 동안 위에서 내려오는 표시 */
export function PullIndicator({ pull, refreshing, top = 0, kid = false }: { pull: number; refreshing: boolean; top?: number; kid?: boolean }) {
  if (pull <= 0 && !refreshing) return null
  const ready = pull >= TRIGGER
  return (
    <div className="pointer-events-none absolute inset-x-0 z-40 flex justify-center" style={{ top, transform: `translateY(${Math.max(0, pull - 40)}px)` }} aria-live="polite">
      <span className={`flex items-center gap-2 rounded-full bg-gray-800/90 px-4 py-2 text-white shadow-pop ${kid ? 'kid-label' : 't-caption font-semibold'}`}>
        {refreshing ? <Loader2 size={18} className="animate-spin" /> : <ArrowDown size={18} className={ready ? 'rotate-180 transition-transform' : 'transition-transform'} />}
        {refreshing ? '새로 불러오는 중이에요' : ready ? '놓으면 새로고침' : '아래로 당겨 새로고침'}
      </span>
    </div>
  )
}
