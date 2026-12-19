"use client"
import { useId } from 'react'
import { Gloss } from './ui'

export type AvatarKey = 'bear' | 'rabbit' | 'cat' | 'dog' | 'penguin' | 'fox' | 'lion' | 'panda' | 'dino' | 'robot' | 'star' | 'flower' | 'wolf'
export const AVATARS: { key: AvatarKey; name: string }[] = [
  { key: 'bear', name: '곰' },
  { key: 'rabbit', name: '토끼' },
  { key: 'cat', name: '고양이' },
  { key: 'dog', name: '강아지' },
  { key: 'penguin', name: '펭귄' },
  { key: 'fox', name: '여우' },
  { key: 'wolf', name: '늑대' },
  { key: 'lion', name: '사자' },
  { key: 'panda', name: '판다' },
  { key: 'dino', name: '공룡' },
  { key: 'robot', name: '로봇' },
  { key: 'star', name: '별' },
  { key: 'flower', name: '꽃' },
]

const INK = '#7A4A1C'

/** 방사형 그라데이션 (밝은 곳 -> 중간 -> 어두운 곳) */
function G({ id, c }: { id: string; c: [string, string, string] }) {
  return (
    <radialGradient id={id} cx="36%" cy="28%" r="85%">
      <stop offset="0%" stopColor={c[0]} />
      <stop offset="60%" stopColor={c[1]} />
      <stop offset="100%" stopColor={c[2]} />
    </radialGradient>
  )
}
/** 기분 얼굴과 같은 눈·볼·입 */
function Face({ y = 34, eye = INK, mouth = true, blush = true }: { y?: number; eye?: string; mouth?: boolean; blush?: boolean }) {
  return (
    <>
      <circle cx="24.5" cy={y} r="2.8" fill={eye} />
      <circle cx="39.5" cy={y} r="2.8" fill={eye} />
      <circle cx="25.4" cy={y - 1} r="0.95" fill="#fff" />
      <circle cx="40.4" cy={y - 1} r="0.95" fill="#fff" />
      {blush && (
        <>
          <ellipse cx="18.5" cy={y + 6} rx="3.6" ry="2.3" fill="#FF9E7A" opacity="0.5" />
          <ellipse cx="45.5" cy={y + 6} rx="3.6" ry="2.3" fill="#FF9E7A" opacity="0.5" />
        </>
      )}
      {mouth && <path d={`M28.5 ${y + 7} Q32 ${y + 11.5} 35.5 ${y + 7}`} stroke={INK} strokeWidth="2.2" fill="none" strokeLinecap="round" />}
    </>
  )
}

/** 저장된 값이 비었거나 모르는 값이어도 빈 원이 되지 않게 동물 하나로 정한다 (같은 값이면 항상 같은 동물) */
function knownKey(k: string | null | undefined): AvatarKey {
  if (!k) return 'bear'
  if (AVATARS.some((a) => a.key === k)) return k as AvatarKey
  return AVATARS[[...k].reduce((n, ch) => n + ch.codePointAt(0)!, 0) % AVATARS.length].key
}
/** 그라데이션을 못 그리는 브라우저에서 대신 칠할 색 */
const FLAT: Record<string, string> = {
  a: '#CF8F55', b: '#FDEAF2', c: '#A9B3C2', d: '#E7B880', e: '#46526A', f: '#F08A3A', g: '#F6C25A',
  h: '#F1F3F7', i: '#6CC05A', j: '#B6C4D8', k: '#FFC83D', m: '#F48FB8', w: '#73839D', n: '#A8672C',
}

/** 아바타 13종 (기분 얼굴과 같은 입체 스타일) */
export function Avatar({ k: raw, size = 48 }: { k: AvatarKey; size?: number }) {
  const k = knownKey(raw)
  const id = useId().replace(/[^a-zA-Z0-9]/g, '')
  const g = (n: string) => `url(#${n}${id}) ${FLAT[n]}`
  const bg: Record<AvatarKey, string> = {
    bear: '#FFEDDF', rabbit: '#FCE6F0', cat: '#E8ECF2', dog: '#F3E9DF', penguin: '#E3F1FC', fox: '#FFEDDF',
    lion: '#FFF4D6', panda: '#DDF5F2', dino: '#E3F5DC', robot: '#E8ECF2', star: '#FFF4D6', flower: '#FCE6F0', wolf: '#E2E8F6',
  }
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <defs>
        <G id={`a${id}`} c={['#EDBB84', '#CF8F55', '#A86A36']} />
        <G id={`b${id}`} c={['#FFFFFF', '#FDEAF2', '#F3C3D8']} />
        <G id={`c${id}`} c={['#D5DBE6', '#A9B3C2', '#7E8A9E']} />
        <G id={`d${id}`} c={['#F6D4A6', '#E7B880', '#C89A62']} />
        <G id={`e${id}`} c={['#6B7A92', '#46526A', '#2B3447']} />
        <G id={`f${id}`} c={['#FFB067', '#F08A3A', '#D4691F']} />
        <G id={`g${id}`} c={['#FFE08A', '#F6C25A', '#E3A22F']} />
        <G id={`h${id}`} c={['#FFFFFF', '#F1F3F7', '#D5DBE5']} />
        <G id={`i${id}`} c={['#A6E58F', '#6CC05A', '#4BA03C']} />
        <G id={`j${id}`} c={['#E3EAF4', '#B6C4D8', '#8C9DB5']} />
        <G id={`k${id}`} c={['#FFE488', '#FFC83D', '#F0A91C']} />
        <G id={`m${id}`} c={['#FFB0CD', '#F48FB8', '#DE6C9A']} />
        <G id={`w${id}`} c={['#A9B6CB', '#73839D', '#4C5A73']} />
        <G id={`n${id}`} c={['#C98A4A', '#A8672C', '#7E4A1B']} />
      </defs>
      <circle cx="32" cy="32" r="32" fill={bg[k]} />
      {k === 'bear' && (
        <g>
          <circle cx="16" cy="17" r="8.5" fill={g('n')} /><circle cx="48" cy="17" r="8.5" fill={g('n')} />
          <circle cx="16" cy="17" r="4" fill="#F2C9A0" /><circle cx="48" cy="17" r="4" fill="#F2C9A0" />
          <circle cx="32" cy="35" r="23" fill={g('a')} />
          <ellipse cx="32" cy="43" rx="10" ry="7.5" fill="#F8E0C2" />
          <ellipse cx="32" cy="40.5" rx="3.4" ry="2.5" fill={INK} />
          <Face y={32} mouth={false} />
          <path d="M28.5 45 Q32 48.5 35.5 45" stroke={INK} strokeWidth="2.2" fill="none" strokeLinecap="round" />
        </g>
      )}
      {k === 'rabbit' && (
        <g>
          <ellipse cx="23" cy="14" rx="5.6" ry="13" fill={g('b')} /><ellipse cx="41" cy="14" rx="5.6" ry="13" fill={g('b')} />
          <ellipse cx="23" cy="15" rx="2.6" ry="9" fill="#F7B6CF" /><ellipse cx="41" cy="15" rx="2.6" ry="9" fill="#F7B6CF" />
          <circle cx="32" cy="38" r="21" fill={g('b')} />
          <Face y={36} mouth={false} />
          <ellipse cx="32" cy="41.5" rx="2.2" ry="1.7" fill="#E46A9A" />
          <path d="M28.5 44 Q32 47.5 35.5 44" stroke={INK} strokeWidth="2.2" fill="none" strokeLinecap="round" />
        </g>
      )}
      {k === 'cat' && (
        <g>
          <path d="M12 30 L15 9 L29 20 Z M52 30 L49 9 L35 20 Z" fill={g('c')} strokeLinejoin="round" stroke="#A9B3C2" strokeWidth="2" />
          <path d="M16 24 L17 15 L24 20 Z M48 24 L47 15 L40 20 Z" fill="#F7B6CF" />
          <circle cx="32" cy="36" r="22" fill={g('c')} />
          <ellipse cx="32" cy="43" rx="9.5" ry="6.5" fill="#F1F4F8" />
          <Face y={33} mouth={false} />
          <path d="M30.2 39.2 h3.6 l-1.8 2.2z" fill="#E46A9A" />
          <path d="M28.5 44 Q32 47.5 35.5 44" stroke={INK} strokeWidth="2" fill="none" strokeLinecap="round" />
          <path d="M10 38 h9 M10 43 h9 M45 38 h9 M45 43 h9" stroke="#fff" strokeWidth="1.3" opacity="0.8" strokeLinecap="round" />
        </g>
      )}
      {k === 'dog' && (
        <g>
          <ellipse cx="13" cy="30" rx="7" ry="13" fill={g('n')} transform="rotate(14 13 30)" />
          <ellipse cx="51" cy="30" rx="7" ry="13" fill={g('n')} transform="rotate(-14 51 30)" />
          <circle cx="32" cy="36" r="21.5" fill={g('d')} />
          <ellipse cx="32" cy="44" rx="10.5" ry="8" fill="#FBEBD3" />
          <ellipse cx="32" cy="40" rx="3.6" ry="2.7" fill={INK} />
          <Face y={33} mouth={false} />
          <path d="M32 42.5 v2 M28.3 45.5 Q32 49 35.7 45.5" stroke={INK} strokeWidth="2" fill="none" strokeLinecap="round" />
        </g>
      )}
      {k === 'penguin' && (
        <g>
          <circle cx="32" cy="35" r="23" fill={g('e')} />
          <path d="M32 22 C21 22 17 33 19.5 42 C23 51 41 51 44.5 42 C47 33 43 22 32 22 Z" fill={g('h')} />
          <Face y={33} blush />
          <path d="M28 38.5 Q32 36.5 36 38.5 L32 43.5 Z" fill="#FFB020" />
        </g>
      )}
      {k === 'fox' && (
        <g>
          <path d="M11 30 L14 8 L29 20 Z M53 30 L50 8 L35 20 Z" fill={g('f')} stroke="#D4691F" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M15.5 23 L16.5 13 L24 19 Z M48.5 23 L47.5 13 L40 19 Z" fill="#fff" />
          <path d="M9 34 C9 21 20 17 32 17 C44 17 55 21 55 34 C55 46 43 54 32 54 C21 54 9 46 9 34 Z" fill={g('f')} />
          <path d="M11 38 C19 38 27 44 32 54 C37 44 45 38 53 38 C50 48 41 54 32 54 C23 54 14 48 11 38 Z" fill="#fff" />
          <Face y={33} mouth={false} />
          <ellipse cx="32" cy="46.5" rx="2.6" ry="2" fill={INK} />
        </g>
      )}
      {k === 'wolf' && (
        <g>
          <path d="M10 33 L13 5 L30 21 Z M54 33 L51 5 L34 21 Z" fill={g('w')} stroke="#5D6C86" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M15 24 L16 12 L25 21 Z M49 24 L48 12 L39 21 Z" fill="#EDF1F8" />
          {/* 볼의 삐죽한 털 */}
          <path d="M32 16 C46 16 54 25 54 34 L60 40 L52 42 L56 49 L46 49 C42 53 37 55 32 55 C27 55 22 53 18 49 L8 49 L12 42 L4 40 L10 34 C10 25 18 16 32 16 Z" fill={g('w')} />
          <path d="M12 40 C21 36 26 30 32 22 C38 30 43 36 52 40 L49 43 L52 47 L45 47 C42 52 37 55 32 55 C27 55 22 52 19 47 L12 47 L15 43 Z" fill="#F4F6FA" />
          <Face y={33} mouth={false} />
          <path d="M28.5 40.5 Q32 38.5 35.5 40.5 Q34 44.5 32 44.5 Q30 44.5 28.5 40.5 Z" fill="#2B3447" />
          <path d="M32 44.5 v2 M27.5 46.5 Q32 51 36.5 46.5" stroke={INK} strokeWidth="2" fill="none" strokeLinecap="round" />
          <path d="M34.6 48.2 l1.2 2.6 1.4 -3.4" fill="#fff" />
        </g>
      )}
      {k === 'lion' && (
        <g>
          {Array.from({ length: 12 }, (_, i) => {
            const a = (i / 12) * Math.PI * 2
            return <circle key={i} cx={32 + Math.cos(a) * 18.5} cy={34 + Math.sin(a) * 18.5} r="8" fill={g('f')} />
          })}
          <circle cx="32" cy="34" r="17.5" fill={g('g')} />
          <ellipse cx="32" cy="41" rx="7" ry="5" fill="#FFF0C9" />
          <Face y={31} mouth={false} />
          <ellipse cx="32" cy="38.5" rx="2.6" ry="1.9" fill={INK} />
          <path d="M28.5 42 Q32 45.5 35.5 42" stroke={INK} strokeWidth="2" fill="none" strokeLinecap="round" />
        </g>
      )}
      {k === 'panda' && (
        <g>
          <circle cx="16" cy="17" r="8" fill={g('e')} /><circle cx="48" cy="17" r="8" fill={g('e')} />
          <circle cx="32" cy="36" r="22.5" fill={g('h')} />
          <ellipse cx="23.5" cy="33" rx="5.8" ry="7" fill={g('e')} transform="rotate(-18 23.5 33)" />
          <ellipse cx="40.5" cy="33" rx="5.8" ry="7" fill={g('e')} transform="rotate(18 40.5 33)" />
          <Face y={33} eye="#fff" blush mouth={false} />
          <ellipse cx="32" cy="41" rx="3" ry="2.2" fill="#2B3447" />
          <path d="M28.5 44.5 Q32 48 35.5 44.5" stroke={INK} strokeWidth="2" fill="none" strokeLinecap="round" />
        </g>
      )}
      {k === 'dino' && (
        <g>
          <path d="M18 16 l4 -8 4 8 M28 13 l4 -9 4 9 M38 16 l4 -8 4 8" fill="#3F9A33" stroke="#3F9A33" strokeWidth="1.5" strokeLinejoin="round" />
          <circle cx="32" cy="36" r="23" fill={g('i')} />
          <ellipse cx="32" cy="45" rx="13" ry="6.5" fill="#C9EEB9" />
          <Face y={32} mouth={false} />
          <circle cx="27" cy="44" r="1.2" fill={INK} /><circle cx="37" cy="44" r="1.2" fill={INK} />
          <path d="M26 47.5 Q32 51.5 38 47.5" stroke={INK} strokeWidth="2" fill="none" strokeLinecap="round" />
        </g>
      )}
      {k === 'robot' && (
        <g>
          <path d="M32 9 V18" stroke="#6F7F98" strokeWidth="3" strokeLinecap="round" />
          <circle cx="32" cy="8" r="4" fill={g('k')} />
          <rect x="11" y="17" width="42" height="36" rx="13" fill={g('j')} />
          <rect x="17" y="25" width="30" height="17" rx="8.5" fill="#2B3447" />
          <circle cx="25" cy="33.5" r="3.6" fill="#7CC4FF" /><circle cx="39" cy="33.5" r="3.6" fill="#7CC4FF" />
          <circle cx="26" cy="32.4" r="1" fill="#fff" /><circle cx="40" cy="32.4" r="1" fill="#fff" />
          <path d="M26 47.5 Q32 51 38 47.5" stroke="#6F7F98" strokeWidth="2.6" fill="none" strokeLinecap="round" />
        </g>
      )}
      {k === 'star' && (
        <g>
          <path d="M32 8 L39 23 L55 25 L43.5 36.5 L46.5 53 L32 45 L17.5 53 L20.5 36.5 L9 25 L25 23 Z" fill={g('k')} stroke="#F0A91C" strokeWidth="3" strokeLinejoin="round" />
          <Face y={33} mouth blush />
        </g>
      )}
      {k === 'flower' && (
        <g>
          {Array.from({ length: 6 }, (_, i) => {
            const a = (i / 6) * Math.PI * 2
            return <circle key={i} cx={32 + Math.cos(a) * 15} cy={32 + Math.sin(a) * 15} r="10.5" fill={g('m')} />
          })}
          <circle cx="32" cy="32" r="14.5" fill={g('k')} />
          <circle cx="26.5" cy="30" r="2.4" fill={INK} /><circle cx="37.5" cy="30" r="2.4" fill={INK} />
          <circle cx="27.3" cy="29" r="0.8" fill="#fff" /><circle cx="38.3" cy="29" r="0.8" fill="#fff" />
          <path d="M28.5 35 Q32 38.5 35.5 35" stroke={INK} strokeWidth="2" fill="none" strokeLinecap="round" />
        </g>
      )}
      <Gloss />
    </svg>
  )
}
