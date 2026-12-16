"use client"
import { createContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react'

export const ScaleContext = createContext(1)

/** 기기 프레임: 무대 크기에 맞춰 축소 */
export function DeviceFrame({ width, height, kind, children }: { width: number; height: number; kind: 'phone' | 'tablet'; children: ReactNode }) {
  const stageRef = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  const bezel = kind === 'phone' ? 12 : 18

  useLayoutEffect(() => {
    const el = stageRef.current
    if (!el) return
    const update = () => {
      const w = el.clientWidth - 48
      const h = el.clientHeight - 48
      setScale(Math.min(1, w / (width + bezel * 2), h / (height + bezel * 2)))
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [width, height, bezel])

  const outerW = (width + bezel * 2) * scale
  const outerH = (height + bezel * 2) * scale

  return (
    <div ref={stageRef} className="flex h-full w-full items-center justify-center overflow-hidden">
      <div style={{ width: outerW, height: outerH }} className="relative shrink-0">
        <div
          className="absolute top-0 left-0 origin-top-left bg-[#1b1f27] shadow-[0_30px_80px_rgba(31,41,55,0.28)]"
          style={{
            width: width + bezel * 2,
            height: height + bezel * 2,
            padding: bezel,
            borderRadius: kind === 'phone' ? 52 : 40,
            transform: `scale(${scale})`,
          }}
        >
          <div
            className="relative h-full w-full overflow-hidden bg-white"
            style={{ borderRadius: kind === 'phone' ? 42 : 24 }}
          >
            <ScaleContext.Provider value={scale}>{children}</ScaleContext.Provider>
          </div>
        </div>
      </div>
    </div>
  )
}
