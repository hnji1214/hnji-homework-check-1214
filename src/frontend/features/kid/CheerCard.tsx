"use client"
import { useEffect, useState } from 'react'
import { useApp } from '../store'
import { Heart } from 'lucide-react'
import { HeartRain } from '../shared/Burst'
import { haptic, playSound } from '../shared/fx'
import { TODAY, addDays } from '../data'
import { cx } from '../shared/ui'

const SEEN_KEY = 'hw_cheer_seen'
const readSeen = () => {
  try {
    return localStorage.getItem(SEEN_KEY) ?? ''
  } catch {
    return ''
  }
}

/** 보낸 사람 이름으로 고르는 얼굴: 엄마류는 여자, 아빠류는 남자, 그 밖은 중립 */
function faceOf(name: string) {
  if (/엄마|맘|어머니|mom|mother|이모|고모|할머니/i.test(name)) return '👩'
  if (/아빠|아버지|dad|father|삼촌|할아버지/i.test(name)) return '👨'
  return '🧑'
}

function whenText(at: string) {
  const d = at.slice(0, 10)
  const hm = at.slice(11, 16)
  const [h, m] = hm.split(':').map(Number)
  const t = `${h < 12 ? '오전' : '오후'} ${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')}`
  if (d === TODAY) return t
  if (d === addDays(TODAY, -1)) return `어제 ${t}`
  return `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`
}

/** 엄마·아빠가 보낸 칭찬을 대화처럼 보여 주는 영역. 알림함이 아니라 오늘 화면에 바로 나온다 */
export default function CheerChat({ left }: { left: number }) {
  const { recentCheers } = useApp()
  const [seen, setSeen] = useState<string | null>(null)
  const [hearts, setHearts] = useState(0)
  const [all, setAll] = useState(false)
  useEffect(() => setSeen(readSeen()), [])
  if (seen === null || recentCheers.length === 0) return null

  // 오래된 것이 위, 최근 것이 아래 (대화 순서)
  const shown = (all ? recentCheers : recentCheers.slice(0, 3)).slice().reverse()
  const hasNew = recentCheers.some((c) => c.at > seen)

  const thanks = () => {
    try {
      localStorage.setItem(SEEN_KEY, recentCheers[0].at)
    } catch {
      /* 저장 실패는 무시 */
    }
    setSeen(recentCheers[0].at)
    setHearts(Date.now())
    setTimeout(() => setHearts(0), 1900)
    playSound('cheer')
    haptic([15, 30, 15])
  }

  return (
    <section aria-label="엄마 아빠 칭찬" className={cx('relative overflow-hidden rounded-[28px] bg-[#FFF1F6] p-5 shadow-card transition-all', hasNew && 'ring-4 ring-[#F27AA6]')}>
      {hearts > 0 && <HeartRain key={hearts} />}
      <div className="mb-3 flex items-center gap-2">
        <Heart size={24} className={cx('text-[#E0407F]', hasNew && 'anim-heartbeat')} fill="#E0407F" />
        <h2 className="kid-card text-[#9E2A5B]">엄마 아빠가 보낸 말</h2>
        {hasNew && <span className="kid-label rounded-full bg-[#E0407F] px-3 py-0.5 text-white">새 칭찬</span>}
      </div>

      <ul className="space-y-3">
        {shown.map((c) => {
          const fresh = c.at > seen
          return (
            <li key={c.at + c.message} className={cx('flex items-end gap-3', fresh && 'anim-pop')}>
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white text-[34px] shadow-card" aria-hidden>
                {faceOf(c.from)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="kid-label mb-1 text-[#9E2A5B]">
                  {c.from}
                  {c.homeworkTitle && <span className="ml-2 rounded-full bg-white px-2 py-0.5">「{c.homeworkTitle}」</span>}
                </p>
                <div className={cx('relative rounded-[20px] rounded-bl-md px-5 py-3 break-keep shadow-card', fresh ? 'bg-white ring-2 ring-[#F27AA6]' : 'bg-white')}>
                  <p className={cx('text-gray-800', fresh ? 'kid-title' : 'kid-card')}>{c.message}</p>
                </div>
                <p className="kid-label mt-1 text-gray-500">{whenText(c.at)}</p>
              </div>
            </li>
          )
        })}
      </ul>

      <div className="mt-4 flex items-center gap-3">
        {hasNew ? (
          <button onClick={thanks} className="kid-card flex min-h-14 flex-1 items-center justify-center gap-2 rounded-[28px] bg-[#E0407F] text-white transition-transform active:scale-95">
            <Heart size={26} fill="#fff" /> 고마워!
          </button>
        ) : (
          <p className="kid-label flex-1 text-[#9E2A5B]">{left > 0 ? `숙제 ${left}개만 더 하면 또 칭찬받을 수 있어!` : '오늘도 정말 잘했어!'}</p>
        )}
        {recentCheers.length > 3 && (
          <button onClick={() => setAll((v) => !v)} className="kid-label shrink-0 rounded-full bg-white px-4 py-2 text-[#9E2A5B]">
            {all ? '접기' : '이전 말 보기'}
          </button>
        )}
      </div>
    </section>
  )
}
