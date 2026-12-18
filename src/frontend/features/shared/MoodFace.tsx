"use client"
import { useId, type ReactNode } from 'react'
import type { MoodKey } from '@/lib/shared/moods'

/** 오늘의 기분 20종 얼굴 (노란 입체 이모티콘 스타일). viewBox 64 */
const INK = '#8A4B12'
const BLUSH = '#FF9E7A'

const Dots = ({ y = 31, gap = 8, r = 2.7 }: { y?: number; gap?: number; r?: number }) => (
  <>
    <circle cx={32 - gap} cy={y} r={r} fill={INK} />
    <circle cx={32 + gap} cy={y} r={r} fill={INK} />
  </>
)
const Blush = ({ y = 38 }: { y?: number }) => (
  <>
    <ellipse cx="17" cy={y} rx="4" ry="2.6" fill={BLUSH} opacity="0.55" />
    <ellipse cx="47" cy={y} rx="4" ry="2.6" fill={BLUSH} opacity="0.55" />
  </>
)
/** 웃는 눈 (⌒ 모양 위로 볼록) / 감은 눈 (∪ 모양 아래로 볼록) */
const ArcUp = ({ y = 32 }: { y?: number }) => (
  <g stroke={INK} strokeWidth="2.4" fill="none" strokeLinecap="round">
    <path d={`M20 ${y + 2} Q25 ${y - 5} 30 ${y + 2}`} />
    <path d={`M34 ${y + 2} Q39 ${y - 5} 44 ${y + 2}`} />
  </g>
)
const ArcDown = ({ y = 31 }: { y?: number }) => (
  <g stroke={INK} strokeWidth="2.4" fill="none" strokeLinecap="round">
    <path d={`M20 ${y} Q25 ${y + 5} 30 ${y}`} />
    <path d={`M34 ${y} Q39 ${y + 5} 44 ${y}`} />
  </g>
)
const Smile = ({ y = 40, w = 6 }: { y?: number; w?: number }) => (
  <path d={`M${32 - w} ${y} Q32 ${y + 6} ${32 + w} ${y}`} stroke={INK} strokeWidth="2.4" fill="none" strokeLinecap="round" />
)
const Frown = ({ y = 44, w = 5 }: { y?: number; w?: number }) => (
  <path d={`M${32 - w} ${y} Q32 ${y - 5} ${32 + w} ${y}`} stroke={INK} strokeWidth="2.4" fill="none" strokeLinecap="round" />
)
const OpenSmile = ({ y = 39 }: { y?: number }) => (
  <>
    <path d={`M23 ${y} Q32 ${y + 14} 41 ${y} Z`} fill="#7A2E10" />
    <path d={`M27 ${y + 8} Q32 ${y + 4} 37 ${y + 8} Q32 ${y + 12} 27 ${y + 8}`} fill="#FF7A6B" />
  </>
)
/** 큰 흰 눈 + 눈동자 */
const BigEyes = ({ y = 30, dx = 0, dy = 0 }: { y?: number; dx?: number; dy?: number }) => (
  <>
    <circle cx="23.5" cy={y} r="5.6" fill="#fff" />
    <circle cx="40.5" cy={y} r="5.6" fill="#fff" />
    <circle cx={23.5 + dx} cy={y + dy} r="3" fill={INK} />
    <circle cx={40.5 + dx} cy={y + dy} r="3" fill={INK} />
    <circle cx={24.5 + dx} cy={y - 1 + dy} r="0.9" fill="#fff" />
    <circle cx={41.5 + dx} cy={y - 1 + dy} r="0.9" fill="#fff" />
  </>
)
const Brows = ({ kind }: { kind: 'worry' | 'angry' }) => (
  <g stroke={INK} strokeWidth="2.2" strokeLinecap="round" fill="none">
    {kind === 'worry' ? (
      <>
        <path d="M18 21 L28 18.5" />
        <path d="M46 21 L36 18.5" />
      </>
    ) : (
      <>
        <path d="M17 19 L28 24" />
        <path d="M47 19 L36 24" />
      </>
    )}
  </g>
)
const Drop = ({ x, y, c = '#6EB5FF' }: { x: number; y: number; c?: string }) => (
  <path d={`M${x} ${y} q-3.2 4.6 0 7 q3.2 -2.4 0 -7z`} fill={c} />
)

function Features({ mood }: { mood: MoodKey }): ReactNode {
  switch (mood) {
    case 'calm':
      return (<><Dots /><Smile /></>)
    case 'excited':
      return (<><ArcDown /><Smile /><Blush /></>)
    case 'thrilled':
      return (
        <>
          <g stroke={INK} strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 26 L28 30 L19 34" />
            <path d="M45 26 L36 30 L45 34" />
          </g>
          <OpenSmile y={38} /><Blush />
        </>
      )
    case 'proud':
      return (<><ArcUp /><Smile y={39} w={7} /><Blush /></>)
    case 'love':
      return (
        <>
          {[23.5, 40.5].map((x) => (
            <path key={x} d={`M${x} 36 C${x - 8} 30 ${x - 5} 23 ${x} 27.5 C${x + 5} 23 ${x + 8} 30 ${x} 36z`} fill="#FF3D5A" />
          ))}
          <Smile y={40} /><Blush y={39} />
        </>
      )
    case 'grateful':
      return (<><Dots /><path d="M17 36 Q23.5 31 30 36 Q23.5 39 17 36z" fill="#9CCBFF" opacity="0.9" /><path d="M34 36 Q40.5 31 47 36 Q40.5 39 34 36z" fill="#9CCBFF" opacity="0.9" /><Smile y={42} /></>)
    case 'happy':
      return (<><ArcUp /><OpenSmile y={38} /><Blush /></>)
    case 'touched':
      return (
        <>
          <BigEyes y={30} />
          <circle cx="22" cy="28.5" r="1.4" fill="#fff" /><circle cx="39" cy="28.5" r="1.4" fill="#fff" />
          <path d="M28 40 Q32 45 36 40 Q32 42 28 40z" fill={INK} /><Blush />
        </>
      )
    case 'meh':
      return (<><BigEyes y={30} dx={2} dy={1} /><Frown y={43} w={4} /></>)
    case 'bored':
      return (
        <>
          <g stroke={INK} strokeWidth="2.4" strokeLinecap="round">
            <path d="M18 31 H29" /><path d="M35 31 H46" />
          </g>
          <path d="M18 31 Q23.5 25 29 31z" fill="#FFE9A8" opacity="0.9" />
          <path d="M35 31 Q40.5 25 46 31z" fill="#FFE9A8" opacity="0.9" />
          <ellipse cx="32" cy="42" rx="2.4" ry="2" fill="#C9772C" />
        </>
      )
    case 'secret':
      return (
        <>
          <Dots y={30} />
          <rect x="19" y="38" width="26" height="7" rx="3.5" fill="#B7BDC7" />
          <path d="M22 38 v7 M26 38 v7 M30 38 v7 M34 38 v7 M38 38 v7" stroke="#8B93A1" strokeWidth="1.6" />
          <rect x="41" y="39" width="6" height="8" rx="2.5" fill="#9AA2B0" transform="rotate(20 44 43)" />
        </>
      )
    case 'surprised':
      return (<><BigEyes y={29} /><ellipse cx="32" cy="43" rx="3.2" ry="4" fill="#C9472A" /><ellipse cx="32" cy="44" rx="1.8" ry="2" fill="#FF8C6B" /></>)
    case 'worried':
      return (<><Brows kind="worry" /><BigEyes y={31} /><Frown y={44} w={4} /><Blush y={39} /></>)
    case 'sorry':
      return (
        <>
          <g stroke={INK} strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 28 L28 31 L19 34" />
            <path d="M45 28 L36 31 L45 34" />
          </g>
          <path d="M27 44 Q32 41 37 44" stroke={INK} strokeWidth="2.4" fill="none" strokeLinecap="round" />
          <Drop x={48} y={18} />
        </>
      )
    case 'upset':
      return (
        <>
          <Brows kind="worry" />
          <g stroke={INK} strokeWidth="2.4" strokeLinecap="round"><path d="M18 31 H29" /><path d="M35 31 H46" /></g>
          <Frown y={44} w={4} />
          <g fill="#fff" stroke="#C9D6E8" strokeWidth="1"><circle cx="51" cy="40" r="4.5" /><circle cx="47" cy="44" r="3.2" /><circle cx="53" cy="45" r="2.6" /></g>
        </>
      )
    case 'tough':
      return (<><Brows kind="worry" /><BigEyes y={31} dx={-1} dy={1} /><Frown y={45} w={4} /><Drop x={46} y={38} /></>)
    case 'sad':
      return (
        <>
          <ArcDown y={30} />
          <path d="M19 33 Q16 44 19 52 Q23 52 24 50 Q23 41 24 34z" fill="#6EB5FF" opacity="0.85" />
          <path d="M45 33 Q48 44 45 52 Q41 52 40 50 Q41 41 40 34z" fill="#6EB5FF" opacity="0.85" />
          <Frown y={44} w={5} />
        </>
      )
    case 'gloomy':
      return (
        <>
          <g stroke={INK} strokeWidth="2.4" strokeLinecap="round"><path d="M18 31 H29" /><path d="M35 31 H46" /></g>
          <path d="M18 31 Q23.5 26 29 31z" fill="#FFE9A8" opacity="0.9" /><path d="M35 31 Q40.5 26 46 31z" fill="#FFE9A8" opacity="0.9" />
          <Frown y={44} w={5} />
        </>
      )
    case 'angry':
      return (<><Brows kind="angry" /><Dots y={31} gap={8} r={2.9} /><Frown y={45} w={6} /></>)
    case 'scared':
      return (<><BigEyes y={30} /><ellipse cx="32" cy="44" rx="3.2" ry="4.2" fill="#C9472A" /><Drop x={50} y={22} c="#B7DBFF" /></>)
  }
}

const FACE: Partial<Record<MoodKey, [string, string, string]>> = {
  angry: ['#FFB38A', '#F0703E', '#D9482A'],
  scared: ['#E4F1FF', '#9CC8F5', '#6FA6E6'],
}

export function MoodFace({ mood, size = 56 }: { mood: MoodKey; size?: number }) {
  const id = useId().replace(/:/g, '')
  const [a, b, c] = FACE[mood] ?? ['#FFF3B0', '#FFD34F', '#F5A623']
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <defs>
        <radialGradient id={`f${id}`} cx="35%" cy="28%" r="85%">
          <stop offset="0%" stopColor={a} />
          <stop offset="60%" stopColor={b} />
          <stop offset="100%" stopColor={c} />
        </radialGradient>
      </defs>
      <circle cx="32" cy="33" r="28" fill={`url(#f${id})`} />
      <ellipse cx="24" cy="15" rx="11" ry="5" fill="#fff" opacity="0.35" transform="rotate(-18 24 15)" />
      <Features mood={mood} />
    </svg>
  )
}
