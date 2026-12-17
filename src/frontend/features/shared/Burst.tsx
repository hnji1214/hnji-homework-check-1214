'use client'
import type { CSSProperties } from 'react'
import { StarShape } from './ui'

const COLORS = ['#FFC83D', '#FF8A5B', '#4FB6A5', '#6C9CFF', '#F27AA6', '#8BD450']

/** 체크한 자리에서 별·점이 사방으로 터지고, "+별 N" 글자가 떠오른다 */
export function Burst({ x, y, stars }: { x: number; y: number; stars: number }) {
  return (
    <div className="pointer-events-none absolute z-50" style={{ left: x, top: y }} aria-hidden>
      {Array.from({ length: 14 }, (_, i) => {
        const ang = (i / 14) * Math.PI * 2 + (i % 2) * 0.2
        const r = 70 + (i % 3) * 26
        return (
          <span
            key={i}
            className="absolute"
            style={
              {
                animation: `burst 700ms ${i * 8}ms cubic-bezier(0.2, 0.8, 0.3, 1) both`,
                '--bx': `${Math.cos(ang) * r}px`,
                '--by': `${Math.sin(ang) * r}px`,
              } as CSSProperties
            }
          >
            {i % 3 === 0 ? (
              <StarShape size={18} stroke="#8A5A00" strokeWidth={1} />
            ) : (
              <span className="block rounded-full" style={{ width: 9 + (i % 3) * 2, height: 9 + (i % 3) * 2, background: COLORS[i % COLORS.length] }} />
            )}
          </span>
        )
      })}
      <span className="kid-card absolute -translate-x-1/2 font-extrabold whitespace-nowrap text-star-ink" style={{ animation: 'float-up 900ms ease-out both', textShadow: '0 1px 0 #fff, 0 0 8px #fff' }}>
        +{stars}
      </span>
    </div>
  )
}

/** 화면 위에서 색종이가 떨어진다 (오늘 숙제를 다 했을 때) */
export function Confetti({ count = 44 }: { count?: number }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-[60] overflow-hidden" aria-hidden>
      {Array.from({ length: count }, (_, i) => {
        const left = (i * 37) % 100
        const dur = 2200 + ((i * 53) % 1400)
        const delay = (i * 41) % 900
        const w = 8 + (i % 4) * 3
        return (
          <span
            key={i}
            className="absolute top-0 block"
            style={
              {
                left: `${left}%`,
                width: w,
                height: w * (i % 2 ? 1 : 1.6),
                borderRadius: i % 3 === 0 ? '50%' : 2,
                background: COLORS[i % COLORS.length],
                animation: `confetti ${dur}ms ${delay}ms linear both`,
                '--drift': `${((i % 5) - 2) * 36}px`,
                '--spin': `${360 + (i % 4) * 180}deg`,
              } as CSSProperties
            }
          />
        )
      })}
    </div>
  )
}

/** 보호자가 칭찬을 보냈을 때: 하트가 아래에서 떠오른다 */
export function HeartRain() {
  return (
    <div className="pointer-events-none fixed inset-0 z-[90] overflow-hidden" aria-hidden>
      {Array.from({ length: 10 }, (_, i) => (
        <span
          key={i}
          className="absolute bottom-0 text-[#E0407F]"
          style={
            {
              left: `${10 + ((i * 29) % 80)}%`,
              fontSize: 22 + (i % 3) * 8,
              animation: `heart-rise ${1300 + (i % 4) * 250}ms ${i * 90}ms ease-out both`,
              '--drift': `${((i % 5) - 2) * 18}px`,
            } as CSSProperties
          }
        >
          ♥
        </span>
      ))}
    </div>
  )
}
