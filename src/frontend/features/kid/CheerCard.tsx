"use client"
import { useEffect, useState } from 'react'
import { Heart } from 'lucide-react'
import { useApp } from '../store'
import { josa } from '../data'
import { Mascot, cx } from '../shared/ui'
import { HeartRain } from '../shared/Burst'
import { haptic, playSound } from '../shared/fx'

const SEEN_KEY = 'hw_cheer_seen'
const readSeen = () => {
  try {
    return localStorage.getItem(SEEN_KEY) ?? ''
  } catch {
    return ''
  }
}

/** 오늘 화면 맨 위에 크게 보이는 칭찬 카드. 읽기 전에는 도드라지고, "고마워!"를 누르면 차분해진다 */
export default function CheerCard({ left }: { left: number }) {
  const { recentCheers } = useApp()
  const [seen, setSeen] = useState<string | null>(null)
  const [idx, setIdx] = useState(0)
  const [hearts, setHearts] = useState(0)
  useEffect(() => setSeen(readSeen()), [])

  const cheers = recentCheers.slice(0, 3)
  const c = cheers[idx] ?? cheers[0]
  if (!c || seen === null) return null
  const isNew = c.at > seen

  const thanks = () => {
    try {
      localStorage.setItem(SEEN_KEY, cheers[0].at)
    } catch {
      /* 저장 실패는 무시 */
    }
    setSeen(cheers[0].at)
    setHearts(Date.now())
    setTimeout(() => setHearts(0), 1900)
    playSound('cheer')
    haptic([15, 30, 15])
  }

  return (
    <section
      className={cx(
        'relative overflow-hidden rounded-[28px] shadow-card transition-all duration-300',
        isNew ? 'bg-[#FFE3EE] p-6 ring-4 ring-[#F27AA6]' : 'bg-[#FFF1F6] px-6 py-4',
      )}
    >
      {hearts > 0 && <HeartRain key={hearts} />}
      <div className="flex items-start gap-4">
        <Mascot size={isNew ? 84 : 60} mood="cheer" className={isNew ? 'anim-jump' : ''} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <Heart size={isNew ? 28 : 22} className={cx('text-[#E0407F]', isNew && 'anim-heartbeat')} fill="#E0407F" />
            <span className="kid-card text-[#9E2A5B]">{josa(c.from, '이', '가')} 칭찬해 줬어!</span>
            {isNew && <span className="kid-label rounded-full bg-[#E0407F] px-3 py-0.5 text-white">새 칭찬</span>}
          </div>
          {c.homeworkTitle && <p className="kid-label mt-1 text-[#9E2A5B]">「{c.homeworkTitle}」 잘했어</p>}
          <p className={cx('mt-2 break-keep text-gray-800', isNew ? 'kid-title' : 'kid-card')}>{c.message}</p>
        </div>
      </div>

      {isNew ? (
        <button onClick={thanks} className="kid-card mt-4 flex min-h-14 w-full items-center justify-center gap-2 rounded-[28px] bg-[#E0407F] text-white transition-transform active:scale-95">
          <Heart size={26} fill="#fff" /> 고마워!
        </button>
      ) : (
        <div className="mt-3 flex items-center justify-between gap-3">
          <p className="kid-label text-[#9E2A5B]">
            {left > 0 ? `숙제 ${left}개만 더 하면 또 칭찬받을 수 있어!` : '오늘도 정말 잘했어!'}
          </p>
          {cheers.length > 1 && (
            <button onClick={() => setIdx((i) => (i + 1) % cheers.length)} className="kid-label shrink-0 rounded-full bg-white px-4 py-2 text-[#9E2A5B]">
              다른 칭찬 {idx + 1}/{cheers.length}
            </button>
          )}
        </div>
      )}
    </section>
  )
}
