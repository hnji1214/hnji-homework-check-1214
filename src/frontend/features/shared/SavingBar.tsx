'use client'
import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { subscribePending } from '@/lib/client/api'

/** 저장·반영 중일 때 화면 위쪽에 보이는 표시 (0.2초 이상 걸릴 때만 나타남) */
export default function SavingBar() {
  const kid = usePathname().startsWith('/kid')
  const [n, setN] = useState(0)
  const [show, setShow] = useState(false)
  useEffect(() => subscribePending(setN), [])
  useEffect(() => {
    if (n === 0) return setShow(false)
    const t = setTimeout(() => setShow(true), 200)
    return () => clearTimeout(t)
  }, [n])
  if (!show) return null
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 top-0 z-[100] flex flex-col items-center">
      <div className="h-1 w-full overflow-hidden bg-sky-100">
        <div className="h-full w-1/3 animate-[saving_1s_ease-in-out_infinite] bg-sky-700" />
      </div>
      <span className="mt-2 rounded-full bg-gray-800/90 px-3 py-1 text-[13px] font-semibold text-white">{kid ? '잠깐만! 저장하고 있어…' : '저장하고 반영하는 중이에요…'}</span>
    </div>
  )
}
