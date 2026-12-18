"use client"
import { BearAvatar, Gloss } from './ui'

export type AvatarKey = 'bear' | 'rabbit' | 'cat' | 'dog' | 'penguin' | 'fox' | 'lion' | 'panda' | 'dino' | 'robot' | 'star' | 'flower'
export const AVATARS: { key: AvatarKey; name: string }[] = [
  { key: 'bear', name: '곰' },
  { key: 'rabbit', name: '토끼' },
  { key: 'cat', name: '고양이' },
  { key: 'dog', name: '강아지' },
  { key: 'penguin', name: '펭귄' },
  { key: 'fox', name: '여우' },
  { key: 'lion', name: '사자' },
  { key: 'panda', name: '판다' },
  { key: 'dino', name: '공룡' },
  { key: 'robot', name: '로봇' },
  { key: 'star', name: '별' },
  { key: 'flower', name: '꽃' },
]

const INK = '#3D2E00'
const Eyes = ({ y = 33, gap = 7, c = INK }: { y?: number; gap?: number; c?: string }) => (
  <>
    <circle cx={32 - gap} cy={y} r="2.7" fill={c} />
    <circle cx={32 + gap} cy={y} r="2.7" fill={c} />
    <circle cx={32 - gap + 0.9} cy={y - 1} r="0.9" fill="#fff" />
    <circle cx={32 + gap + 0.9} cy={y - 1} r="0.9" fill="#fff" />
  </>
)
const Smile = ({ y = 41 }: { y?: number }) => <path d={`M28.5 ${y} Q32 ${y + 3} 35.5 ${y}`} stroke={INK} strokeWidth="1.8" fill="none" strokeLinecap="round" />
const Cheeks = ({ y = 39 }: { y?: number }) => (
  <>
    <ellipse cx="20" cy={y} rx="3" ry="2" fill="#F59E42" opacity="0.4" />
    <ellipse cx="44" cy={y} rx="3" ry="2" fill="#F59E42" opacity="0.4" />
  </>
)

/** 아바타 12종 (둥근 일러스트) */
export function Avatar({ k, size = 48 }: { k: AvatarKey; size?: number }) {
  if (k === 'bear') return <BearAvatar size={size} />
  const bg: Record<AvatarKey, string> = {
    bear: '#FFEDDF', rabbit: '#FCE6F0', cat: '#E8ECF2', dog: '#F3E9DF', penguin: '#E3F1FC', fox: '#FFEDDF',
    lion: '#FFF4D6', panda: '#DDF5F2', dino: '#E3F5DC', robot: '#E8ECF2', star: '#FFF4D6', flower: '#FCE6F0',
  }
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <circle cx="32" cy="32" r="32" fill={bg[k]} />
      {k === 'rabbit' && (
        <g>
          <ellipse cx="24" cy="15" rx="5" ry="12" fill="#fff" stroke="#E7C3D3" strokeWidth="1.5" />
          <ellipse cx="40" cy="15" rx="5" ry="12" fill="#fff" stroke="#E7C3D3" strokeWidth="1.5" />
          <ellipse cx="24" cy="16" rx="2.2" ry="8" fill="#F6B8CF" />
          <ellipse cx="40" cy="16" rx="2.2" ry="8" fill="#F6B8CF" />
          <ellipse cx="32" cy="38" rx="17" ry="16" fill="#fff" stroke="#E7C3D3" strokeWidth="1.5" />
          <Eyes y={36} /> <ellipse cx="32" cy="41" rx="2" ry="1.5" fill="#E46A9A" /> <Cheeks y={42} />
        </g>
      )}
      {k === 'cat' && (
        <g>
          <path d="M14 26 L17 10 L28 20 Z M50 26 L47 10 L36 20 Z" fill="#9AA5B4" strokeLinejoin="round" />
          <ellipse cx="32" cy="35" rx="19" ry="17" fill="#9AA5B4" />
          <ellipse cx="32" cy="41" rx="9" ry="6" fill="#EEF1F5" />
          <Eyes y={33} /> <path d="M30.5 38.5 h3 l-1.5 2z" fill="#E46A9A" /> <Smile y={41.5} />
          <path d="M14 38 h8 M14 42 h8 M42 38 h8 M42 42 h8" stroke={INK} strokeWidth="1" opacity="0.5" />
        </g>
      )}
      {k === 'dog' && (
        <g>
          <ellipse cx="32" cy="35" rx="18" ry="17" fill="#E2B886" />
          <ellipse cx="15" cy="30" rx="6" ry="12" fill="#8B5A2B" transform="rotate(15 15 30)" />
          <ellipse cx="49" cy="30" rx="6" ry="12" fill="#8B5A2B" transform="rotate(-15 49 30)" />
          <ellipse cx="32" cy="42" rx="9" ry="7" fill="#F6E3C9" />
          <Eyes y={33} /> <ellipse cx="32" cy="39" rx="3.2" ry="2.4" fill={INK} /> <Smile y={43} />
        </g>
      )}
      {k === 'penguin' && (
        <g>
          <ellipse cx="32" cy="35" rx="20" ry="19" fill="#2D3748" />
          <path d="M32 22 C20 22 18 34 20 42 C23 50 41 50 44 42 C46 34 44 22 32 22 Z" fill="#fff" />
          <Eyes y={33} gap={6} /> <path d="M28.5 38 L35.5 38 L32 42 Z" fill="#FFB020" /> <Cheeks y={40} />
        </g>
      )}
      {k === 'fox' && (
        <g>
          <path d="M13 28 L16 9 L28 20 Z M51 28 L48 9 L36 20 Z" fill="#E8772E" />
          <path d="M16.5 22 L17.5 13 L24 19 Z M47.5 22 L46.5 13 L40 19 Z" fill="#fff" />
          <path d="M13 30 C13 20 22 18 32 18 C42 18 51 20 51 30 C51 42 40 52 32 52 C24 52 13 42 13 30 Z" fill="#E8772E" />
          <path d="M17 34 C22 36 27 40 32 52 C37 40 42 36 47 34 C45 46 38 52 32 52 C26 52 19 46 17 34 Z" fill="#fff" />
          <Eyes y={32} /> <ellipse cx="32" cy="45" rx="2.4" ry="1.8" fill={INK} />
        </g>
      )}
      {k === 'lion' && (
        <g>
          {Array.from({ length: 12 }, (_, i) => {
            const a = (i / 12) * Math.PI * 2
            return <circle key={i} cx={32 + Math.cos(a) * 17} cy={34 + Math.sin(a) * 17} r="7" fill="#C2570C" />
          })}
          <circle cx="32" cy="34" r="16" fill="#F6C063" />
          <Eyes y={32} gap={6} /> <ellipse cx="32" cy="38" rx="2.6" ry="2" fill={INK} /> <Smile y={41} /> <Cheeks y={39} />
        </g>
      )}
      {k === 'panda' && (
        <g>
          <circle cx="17" cy="19" r="7" fill="#2D3748" />
          <circle cx="47" cy="19" r="7" fill="#2D3748" />
          <ellipse cx="32" cy="35" rx="19" ry="17" fill="#fff" stroke="#D8DEE6" strokeWidth="1.5" />
          <ellipse cx="24" cy="33" rx="5" ry="6" fill="#2D3748" transform="rotate(-20 24 33)" />
          <ellipse cx="40" cy="33" rx="5" ry="6" fill="#2D3748" transform="rotate(20 40 33)" />
          <Eyes y={33} c="#fff" /> <ellipse cx="32" cy="40" rx="2.6" ry="2" fill={INK} /> <Smile y={43} />
        </g>
      )}
      {k === 'dino' && (
        <g>
          <path d="M22 16 l4 -7 4 7 M30 14 l4 -7 4 7 M38 16 l4 -7 4 7" fill="#2E7D24" />
          <ellipse cx="32" cy="36" rx="20" ry="18" fill="#6CC05A" />
          <ellipse cx="32" cy="44" rx="12" ry="6" fill="#B8E3A8" />
          <Eyes y={32} gap={8} /> <circle cx="28" cy="43" r="1" fill={INK} /> <circle cx="36" cy="43" r="1" fill={INK} /> <Cheeks y={38} />
        </g>
      )}
      {k === 'robot' && (
        <g>
          <path d="M32 10 V18" stroke="#4A5A70" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="32" cy="9" r="3.5" fill="#FFC83D" stroke="#8A5A00" strokeWidth="1" />
          <rect x="14" y="18" width="36" height="32" rx="9" fill="#B5C2D3" />
          <rect x="19" y="24" width="26" height="15" rx="6" fill="#2D3748" />
          <circle cx="26" cy="31.5" r="3" fill="#4DA8E8" />
          <circle cx="38" cy="31.5" r="3" fill="#4DA8E8" />
          <path d="M26 44 h12" stroke="#4A5A70" strokeWidth="2.5" strokeLinecap="round" />
        </g>
      )}
      {k === 'star' && (
        <g>
          <polygon points="32,10 38.5,24 54,26 42.5,37 45.5,52 32,45 18.5,52 21.5,37 10,26 25.5,24" fill="#FFC83D" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
          <Eyes y={33} gap={5} /> <Smile y={38} />
        </g>
      )}
      {k === 'flower' && (
        <g>
          {Array.from({ length: 6 }, (_, i) => {
            const a = (i / 6) * Math.PI * 2
            return <circle key={i} cx={32 + Math.cos(a) * 13} cy={32 + Math.sin(a) * 13} r="9" fill="#F48FB8" />
          })}
          <circle cx="32" cy="32" r="11" fill="#FFC83D" />
          <Eyes y={30} gap={4} /> <Smile y={34} />
        </g>
      )}
      <Gloss />
    </svg>
  )
}
