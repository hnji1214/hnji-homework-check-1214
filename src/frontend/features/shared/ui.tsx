"use client"
import { useEffect, useId, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { SUBJECTS, REWARD_ICONS, type SubjectKey, type RewardIconKey } from '../data'

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ')
}

/** 사용자가 입력한 글을 띄어쓰기 그대로 보여 준다 (HTML 은 이어진 공백을 하나로 합친다) */
export function Raw({ children, wrap }: { children: ReactNode; wrap?: boolean }) {
  return <span className={wrap ? 'whitespace-pre-wrap' : 'whitespace-pre'}>{children}</span>
}

/* ---------- 별 모양 (채움 / 반 / 빈) ---------- */
const STAR_D =
  'M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z'

/** 노란 별 (기분 얼굴과 같은 입체 그라데이션). fill 을 따로 주면 그 색으로 칠한다 */
export function StarShape({
  size = 20,
  fill,
  stroke = 'none',
  strokeWidth = 1.5,
  variant = 'full',
  className,
}: {
  size?: number
  fill?: string
  stroke?: string
  strokeWidth?: number
  variant?: 'full' | 'half' | 'empty'
  className?: string
}) {
  const id = useId().replace(/:/g, '')
  const paint = fill ?? `url(#sg${id})`
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden>
      <defs>
        <radialGradient id={`sg${id}`} cx="36%" cy="26%" r="85%">
          <stop offset="0%" stopColor="#FFF3B0" />
          <stop offset="55%" stopColor="#FFD34F" />
          <stop offset="100%" stopColor="#F5A623" />
        </radialGradient>
        <clipPath id={`hc${id}`}><rect x="0" y="0" width="12" height="24" /></clipPath>
      </defs>
      {variant === 'empty' ? (
        <path d={STAR_D} fill="#EEF0F4" stroke="#D5DAE2" strokeWidth={1} strokeLinejoin="round" />
      ) : variant === 'half' ? (
        <>
          <path d={STAR_D} fill="#EEF0F4" stroke="#D5DAE2" strokeWidth={1} strokeLinejoin="round" />
          <path d={STAR_D} fill={paint} clipPath={`url(#hc${id})`} />
        </>
      ) : (
        <>
          <path d={STAR_D} fill={paint} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round" />
          {fill === undefined && <ellipse cx="9.5" cy="7.6" rx="3.6" ry="1.6" fill="#fff" opacity="0.55" transform="rotate(-28 9.5 7.6)" />}
        </>
      )}
    </svg>
  )
}

/* ---------- 과목 아이콘 (연한 원 + 진한 아이콘) ---------- */
/** 아이콘 원에 쓰는 선명한 색 (글자색 fg 와 별개) */
const VIVID_SUBJECT: Record<SubjectKey, string> = {
  korean: '#FF8A3D', math: '#3B82F6', english: '#8B5CF6', science: '#14B8A6', social: '#F5B000', reading: '#EC4899', academy: '#6B7FA3', etc: '#C98B5B',
}
const VIVID_REWARD: Record<RewardIconKey, string> = {
  game: '#8B5CF6', icecream: '#EC4899', movie: '#FF8A3D', dinner: '#C98B5B', park: '#14B8A6', book: '#3B82F6', moon: '#6B7FA3', dice: '#F5B000',
}
export function SubjectIcon({ subject, size = 40 }: { subject: SubjectKey; size?: number }) {
  const s = { ...SUBJECTS[subject], fg: VIVID_SUBJECT[subject] }
  const Icon = s.icon
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full"
      style={{
        width: size,
        height: size,
        background: `radial-gradient(circle at 30% 24%, ${s.fg}aa 0%, ${s.fg} 62%)`,
        boxShadow: `inset 0 2px 3px rgba(255,255,255,0.45), inset 0 -3px 5px rgba(0,0,0,0.12), 0 3px 8px ${s.fg}40`,
      }}
      aria-hidden
    >
      <Icon size={Math.round(size * 0.5)} color="#fff" strokeWidth={2.4} />
    </span>
  )
}

export function RewardIcon({ icon, size = 80 }: { icon: RewardIconKey; size?: number }) {
  const r = { ...REWARD_ICONS[icon], fg: VIVID_REWARD[icon] }
  const Icon = r.icon
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full"
      style={{
        width: size,
        height: size,
        background: `radial-gradient(circle at 30% 24%, ${r.fg}aa 0%, ${r.fg} 62%)`,
        boxShadow: `inset 0 2px 4px rgba(255,255,255,0.45), inset 0 -4px 6px rgba(0,0,0,0.12), 0 4px 12px ${r.fg}40`,
      }}
      aria-hidden
    >
      <Icon size={Math.round(size * 0.5)} color="#fff" strokeWidth={2.2} />
    </span>
  )
}

/* ---------- 마스코트 "숙제별" (6.9) ---------- */
export type MascotMood = 'hello' | 'cheer' | 'celebrate' | 'rest'
export function Mascot({ size = 64, mood = 'hello', className }: { size?: number; mood?: MascotMood; className?: string }) {
  const id = useId().replace(/:/g, '')
  const ink = '#7A4A1C'
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className={className} aria-hidden>
      <defs>
        <radialGradient id={`mg${id}`} cx="36%" cy="26%" r="85%">
          <stop offset="0%" stopColor="#FFF3B0" />
          <stop offset="55%" stopColor="#FFD34F" />
          <stop offset="100%" stopColor="#F5A623" />
        </radialGradient>
      </defs>
      <ellipse cx="50" cy="95" rx="24" ry="3.5" fill="#3D2E00" opacity="0.1" />
      {mood === 'celebrate' && (
        <g stroke="#FFB020" strokeWidth="4" strokeLinecap="round">
          <path d="M10 30 L4 24" />
          <path d="M90 30 L96 24" />
          <path d="M50 4 L50 -2" />
        </g>
      )}
      <g transform="translate(-2 -1) scale(4.33)">
        <path d={STAR_D} fill={`url(#mg${id})`} stroke="#F5A623" strokeWidth="0.35" strokeLinejoin="round" />
      </g>
      <ellipse cx="38" cy="26" rx="14" ry="5.5" fill="#fff" opacity="0.5" transform="rotate(-24 38 26)" />
      <ellipse cx="33" cy="62" rx="5.5" ry="3.4" fill="#FF9E7A" opacity="0.55" />
      <ellipse cx="67" cy="62" rx="5.5" ry="3.4" fill="#FF9E7A" opacity="0.55" />
      {mood === 'rest' ? (
        <g stroke={ink} strokeWidth="3" strokeLinecap="round" fill="none">
          <path d="M37 54 Q42 58 47 54" />
          <path d="M53 54 Q58 58 63 54" />
          <path d="M46 64 Q50 66 54 64" />
        </g>
      ) : mood === 'cheer' || mood === 'celebrate' ? (
        <g stroke={ink} strokeWidth="3" strokeLinecap="round" fill="none">
          <path d="M37 56 Q42 49 47 56" />
          <path d="M53 56 Q58 49 63 56" />
          <path d="M42 61 Q50 74 58 61 Z" fill="#7A2E10" stroke="none" />
          <path d="M46 68 Q50 65 54 68 Q50 71 46 68" fill="#FF7A6B" stroke="none" />
        </g>
      ) : (
        <g>
          <circle cx="41" cy="54" r="3.8" fill={ink} />
          <circle cx="59" cy="54" r="3.8" fill={ink} />
          <circle cx="42.2" cy="52.6" r="1.2" fill="#fff" />
          <circle cx="60.2" cy="52.6" r="1.2" fill="#fff" />
          <path d="M44 62 Q50 68.5 56 62" stroke={ink} strokeWidth="3" strokeLinecap="round" fill="none" />
        </g>
      )}
    </svg>
  )
}

/* ---------- 아바타: 곰 ---------- */
/** 아바타 위에 덧씌우는 입체감(광택 + 아래쪽 은은한 그림자). 원 모양 안에서만 보인다 */
export function Gloss() {
  const id = useId().replace(/:/g, '')
  return (
    <>
      <defs>
        <radialGradient id={`g${id}`} cx="30%" cy="22%" r="75%">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.62" />
          <stop offset="45%" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`s${id}`} cx="50%" cy="108%" r="70%">
          <stop offset="0%" stopColor="#3d2e00" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#3d2e00" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="32" cy="32" r="32" fill={`url(#s${id})`} />
      <circle cx="32" cy="32" r="32" fill={`url(#g${id})`} />
    </>
  )
}

export function BearAvatar({ size = 48 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <circle cx="32" cy="32" r="32" fill="#FFEDDF" />
      <circle cx="17" cy="19" r="7.5" fill="#B9773E" />
      <circle cx="47" cy="19" r="7.5" fill="#B9773E" />
      <circle cx="17" cy="19" r="3.5" fill="#E9B98A" />
      <circle cx="47" cy="19" r="3.5" fill="#E9B98A" />
      <ellipse cx="32" cy="35" rx="19" ry="18" fill="#C9864B" />
      <ellipse cx="32" cy="42" rx="9" ry="7" fill="#F1D3B2" />
      <circle cx="25" cy="33" r="2.4" fill="#3D2E00" />
      <circle cx="39" cy="33" r="2.4" fill="#3D2E00" />
      <ellipse cx="32" cy="39.5" rx="3" ry="2.2" fill="#3D2E00" />
      <path d="M29 44 Q32 46.5 35 44" stroke="#3D2E00" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <ellipse cx="21" cy="40" rx="3" ry="2" fill="#F59E42" opacity="0.4" />
      <ellipse cx="43" cy="40" rx="3" ry="2" fill="#F59E42" opacity="0.4" />
      <circle cx="26" cy="32" r="0.9" fill="#fff" />
      <circle cx="40" cy="32" r="0.9" fill="#fff" />
      <Gloss />
    </svg>
  )
}

/* ---------- 월계관 (연속 달성) ---------- */
export function Laurel({ size = 32, className }: { size?: number; className?: string }) {
  const leaf = (x: number, y: number, r: number) => (
    <ellipse cx={x} cy={y} rx="3.2" ry="6" transform={`rotate(${r} ${x} ${y})`} fill="#3A9A2E" />
  )
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" className={className} aria-hidden>
      {leaf(10, 30, -20)}
      {leaf(8, 21, -5)}
      {leaf(11, 12, 15)}
      {leaf(38, 30, 20)}
      {leaf(40, 21, 5)}
      {leaf(37, 12, -15)}
      <path d="M14 38 Q24 44 34 38" stroke="#2E7D24" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      <path
        d="M24 14 l3 6 6.5 1 -4.7 4.5 1.1 6.5 -5.9 -3.1 -5.9 3.1 1.1 -6.5 -4.7 -4.5 6.5 -1z"
        fill="#FFC83D"
        stroke="#8A5A00"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/* ---------- 스위치 ---------- */
export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={cx(
        'relative h-[30px] w-[52px] shrink-0 rounded-full transition-colors duration-200',
        on ? 'bg-sky-700' : 'bg-gray-300',
      )}
    >
      <span
        className={cx(
          'absolute top-[3px] left-[3px] h-6 w-6 rounded-full bg-white shadow-card transition-transform duration-200',
          on && 'translate-x-[22px]',
        )}
      />
    </button>
  )
}

/* ---------- 바텀시트 (6.6) ---------- */
export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
  kid,
}: {
  open: boolean
  onClose: () => void
  title?: ReactNode
  children: ReactNode
  footer?: ReactNode
  kid?: boolean
}) {
  if (!open) return null
  return (
    <div className="absolute inset-0 z-40 flex flex-col justify-end">
      <div className="anim-fade absolute inset-0 bg-[rgba(31,41,55,0.4)]" onClick={onClose} />
      <div
        role="dialog"
        aria-modal
        className="anim-sheet relative flex max-h-[90%] flex-col rounded-t-[24px] bg-white shadow-sheet"
      >
        <div className="mx-auto mt-2.5 h-1 w-9 rounded-full bg-gray-300" />
        {title && (
          <div className="flex items-center justify-between px-5 pt-3 pb-2">
            <h2 className={kid ? 'kid-title text-gray-800' : 't-h1 text-gray-800'}>{title}</h2>
            <button onClick={onClose} aria-label="닫기" className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full text-gray-600 hover:bg-gray-100">
              <X size={22} />
            </button>
          </div>
        )}
        <div className="no-scrollbar overflow-y-auto px-5 pb-4">{children}</div>
        {footer && <div className="border-t border-gray-200 px-5 pt-3 pb-5">{footer}</div>}
      </div>
    </div>
  )
}

/* ---------- 토스트 ---------- */
export function Toast({ text, onDone, kid, bottom }: { text: string | null; onDone: () => void; kid?: boolean; bottom: number }) {
  useEffect(() => {
    if (!text) return
    const t = setTimeout(onDone, kid ? 4000 : 3000)
    return () => clearTimeout(t)
  }, [text, kid, onDone])
  if (!text) return null
  return (
    <div
      role="status"
      className={cx(
        'anim-toast absolute left-1/2 z-50 w-max max-w-[90%] rounded-[12px] bg-gray-800 text-center text-white shadow-pop',
        kid ? 'kid-body px-6 py-4' : 't-body px-4 py-3',
      )}
      style={{ bottom }}
    >
      {text}
    </div>
  )
}
