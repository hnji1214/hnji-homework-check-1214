"use client"
import { useId } from 'react'

export type ParentKind = 'mom' | 'dad' | 'other'

/** 보낸 사람 이름으로 캐릭터를 고른다: 엄마류 / 아빠류 / 그 밖 */
export function parentKindOf(name: string): ParentKind {
  if (/엄마|맘|어머니|mom|mother|이모|고모|할머니/i.test(name)) return 'mom'
  if (/아빠|아버지|dad|father|삼촌|할아버지/i.test(name)) return 'dad'
  return 'other'
}

const INK = '#3A2A1E'
const HAIR = '#2E2D33'

/** 어깨까지 보이는 입체(점토) 느낌의 부모 캐릭터. viewBox 64 */
export function ParentFace({ kind, size = 64 }: { kind: ParentKind; size?: number }) {
  const id = useId().replace(/:/g, '')
  const bg = kind === 'mom' ? ['#FFE3EE', '#FFC9DD'] : kind === 'dad' ? ['#E1ECFF', '#C4D8FF'] : ['#E1F6DB', '#C5EBBB']
  const top = kind === 'mom' ? ['#A48BF0', '#7B5FD6'] : kind === 'dad' ? ['#E6BE9F', '#C99774'] : ['#7FD08A', '#4DB063']
  const hair = kind === 'other' ? ['#7A5636', '#5A3D24'] : [ '#46454E', HAIR]
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <defs>
        <clipPath id={`c${id}`}><circle cx="32" cy="32" r="32" /></clipPath>
        <linearGradient id={`b${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={bg[0]} /><stop offset="1" stopColor={bg[1]} /></linearGradient>
        <radialGradient id={`s${id}`} cx="38%" cy="30%" r="80%"><stop offset="0" stopColor="#FFE9D2" /><stop offset="0.6" stopColor="#FAD0AE" /><stop offset="1" stopColor="#EDB48C" /></radialGradient>
        <linearGradient id={`t${id}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={top[0]} /><stop offset="1" stopColor={top[1]} /></linearGradient>
        <linearGradient id={`h${id}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={hair[0]} /><stop offset="1" stopColor={hair[1]} /></linearGradient>
      </defs>
      <g clipPath={`url(#c${id})`}>
        <rect width="64" height="64" fill={`url(#b${id})`} />

        {/* 긴 머리(엄마) 뒷머리 */}
        {kind === 'mom' && (
          <path d="M14 30 C10 14 22 6 32 6 C42 6 54 14 50 30 C52 40 50 50 54 58 L10 58 C14 50 12 40 14 30 Z" fill={`url(#h${id})`} />
        )}

        {/* 몸 (어깨·옷) */}
        <path d="M6 64 C6 50 18 46 32 46 C46 46 58 50 58 64 Z" fill={`url(#t${id})`} />
        {kind === 'dad' && <path d="M26 46 L32 56 L38 46 Z" fill="#fff" />}
        {kind === 'dad' && <path d="M26 46 L32 56 L24 52 Z M38 46 L32 56 L40 52 Z" fill="#B98660" opacity="0.5" />}
        {kind === 'mom' && <path d="M26 46 Q32 53 38 46 Z" fill="#FAD0AE" />}
        {kind === 'other' && <path d="M26 46 Q32 52 38 46 Z" fill="#FAD0AE" />}

        {/* 목 */}
        <rect x="27" y="40" width="10" height="8" rx="3" fill="#F1BE98" />

        {/* 귀 */}
        <ellipse cx="17.5" cy="31" rx="2.6" ry="3.4" fill="#F5C7A2" />
        <ellipse cx="46.5" cy="31" rx="2.6" ry="3.4" fill="#F5C7A2" />

        {/* 얼굴 */}
        <ellipse cx="32" cy="30" rx="14.5" ry="15.5" fill={`url(#s${id})`} />

        {/* 앞머리 */}
        {kind === 'mom' && (
          <>
            <path d="M16.5 30 C14 12 30 10 32 11 C42 10 51 16 47.5 30 C46 24 42 18 34 17 C27 18 19 22 16.5 30 Z" fill={`url(#h${id})`} />
            <path d="M16.5 30 C15 38 17 46 21 50 C18 42 18 36 19 30 Z M47.5 30 C49 38 47 46 43 50 C46 42 46 36 45 30 Z" fill={HAIR} />
          </>
        )}
        {kind === 'dad' && (
          <>
            <path d="M17 29 C14 11 27 8 33 9 C43 8 51 14 47 29 C45 22 41 18 34 17 C26 17.5 20 22 17 29 Z" fill={`url(#h${id})`} />
            <path d="M28 10 Q31 4 37 8 Q34 9 33 12 Z" fill={HAIR} />
          </>
        )}
        {kind === 'other' && (
          <>
            <path d="M17 29 C14 11 27 8 33 9 C43 8 51 14 47 29 C45 22 41 18 34 17 C26 17.5 20 22 17 29 Z" fill={`url(#h${id})`} />
            <polygon points="47,10 48.8,14 53,14.4 49.8,17.2 50.8,21.4 47,19.2 43.2,21.4 44.2,17.2 41,14.4 45.2,14" fill="#FFC83D" stroke="#8A5A00" strokeWidth="0.8" strokeLinejoin="round" />
          </>
        )}

        {/* 눈·볼·입 */}
        <ellipse cx="26" cy="31.5" rx="1.9" ry="2.3" fill={INK} />
        <ellipse cx="38" cy="31.5" rx="1.9" ry="2.3" fill={INK} />
        <circle cx="26.7" cy="30.6" r="0.7" fill="#fff" />
        <circle cx="38.7" cy="30.6" r="0.7" fill="#fff" />
        <ellipse cx="22" cy="37" rx="3" ry="1.9" fill="#FF8FA3" opacity="0.45" />
        <ellipse cx="42" cy="37" rx="3" ry="1.9" fill="#FF8FA3" opacity="0.45" />
        <path d="M28.5 38.5 Q32 42.2 35.5 38.5" stroke={INK} strokeWidth="1.7" fill="none" strokeLinecap="round" />
        <path d="M23.5 27.2 Q26 25.8 28.5 27.2 M35.5 27.2 Q38 25.8 40.5 27.2" stroke={INK} strokeWidth="1.1" fill="none" strokeLinecap="round" opacity="0.7" />

        {/* 광택 */}
        <ellipse cx="22" cy="10" rx="14" ry="6" fill="#fff" opacity="0.18" transform="rotate(-20 22 10)" />
      </g>
    </svg>
  )
}
