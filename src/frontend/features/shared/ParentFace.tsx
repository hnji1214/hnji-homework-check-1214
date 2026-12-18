"use client"

const INK = '#3D2E00'
const SKIN = '#FFDDBF'

export type ParentKind = 'mom' | 'dad' | 'other'

/** 보낸 사람 이름으로 캐릭터를 고른다: 엄마류 / 아빠류 / 그 밖 */
export function parentKindOf(name: string): ParentKind {
  if (/엄마|맘|어머니|mom|mother|이모|고모|할머니/i.test(name)) return 'mom'
  if (/아빠|아버지|dad|father|삼촌|할아버지/i.test(name)) return 'dad'
  return 'other'
}

function Face({ y = 36 }: { y?: number }) {
  return (
    <>
      <ellipse cx="32" cy={y} rx="16" ry="15" fill={SKIN} />
      <ellipse cx="21" cy={y + 6} rx="3.4" ry="2.2" fill="#FF8FA3" opacity="0.55" />
      <ellipse cx="43" cy={y + 6} rx="3.4" ry="2.2" fill="#FF8FA3" opacity="0.55" />
      <path d={`M28 ${y + 7} Q32 ${y + 11.5} 36 ${y + 7}`} stroke={INK} strokeWidth="1.9" fill="none" strokeLinecap="round" />
    </>
  )
}
function Eyes({ y = 37, r = 2.5 }: { y?: number; r?: number }) {
  return (
    <>
      <circle cx="26" cy={y} r={r} fill={INK} />
      <circle cx="38" cy={y} r={r} fill={INK} />
      <circle cx="26.9" cy={y - 0.9} r="0.9" fill="#fff" />
      <circle cx="38.9" cy={y - 0.9} r="0.9" fill="#fff" />
    </>
  )
}

/** 아이들이 좋아하는 둥글둥글한 엄마·아빠 캐릭터 (아바타와 같은 그림체) */
export function ParentFace({ kind, size = 56 }: { kind: ParentKind; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden className="shrink-0">
      {kind === 'mom' && (
        <g>
          <circle cx="32" cy="32" r="32" fill="#FFE3EE" />
          {/* 뒷머리 (단발) */}
          <path d="M9 36 C8 12 56 12 55 36 L55 51 Q50 56 45 50 L19 50 Q14 56 9 51 Z" fill="#8A5530" />
          <Face />
          {/* 앞머리 */}
          <path d="M15 33 C17 16 47 16 49 33 C43 27 37 23 32 23 C26 23 21 27 15 33 Z" fill="#8A5530" />
          <path d="M22 22 Q30 18 38 21" stroke="#B9773E" strokeWidth="1.6" fill="none" strokeLinecap="round" opacity="0.8" />
          <Eyes />
          {/* 리본 */}
          <path d="M44 14 L52 10 L51 20 Z" fill="#F27AA6" />
          <path d="M44 14 L36 10 L37 20 Z" fill="#F27AA6" />
          <circle cx="44" cy="14.5" r="3" fill="#E0407F" />
        </g>
      )}
      {kind === 'dad' && (
        <g>
          <circle cx="32" cy="32" r="32" fill="#E3F1FC" />
          <circle cx="16" cy="38" r="3.4" fill={SKIN} />
          <circle cx="48" cy="38" r="3.4" fill={SKIN} />
          <Face />
          {/* 짧은 머리 + 삐죽 머리카락 */}
          <path d="M15.5 32 C14 12 50 12 48.5 32 C44 25 38 22 32 22 C26 22 20 25 15.5 32 Z" fill="#3B3A4A" />
          <path d="M29 14 Q31 6 36 11 Q33 12 32 15 Z" fill="#3B3A4A" />
          {/* 동그란 안경 */}
          <circle cx="26" cy="36" r="4.8" fill="#fff" fillOpacity="0.5" stroke={INK} strokeWidth="1.5" />
          <circle cx="38" cy="36" r="4.8" fill="#fff" fillOpacity="0.5" stroke={INK} strokeWidth="1.5" />
          <path d="M30.8 36 h2.4" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
          <Eyes y={36} r={1.9} />
        </g>
      )}
      {kind === 'other' && (
        <g>
          <circle cx="32" cy="32" r="32" fill="#E3F5DC" />
          <Face />
          <path d="M15 32 C14 13 50 13 49 32 C44 26 38 22 32 22 C26 22 20 26 15 32 Z" fill="#6B4A2B" />
          <Eyes />
          {/* 별 핀 */}
          <polygon points="46,10 47.8,14 52,14.4 48.8,17.2 49.8,21.4 46,19.2 42.2,21.4 43.2,17.2 40,14.4 44.2,14" fill="#FFC83D" stroke={INK} strokeWidth="1" strokeLinejoin="round" />
        </g>
      )}
    </svg>
  )
}
