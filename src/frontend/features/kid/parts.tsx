"use client"
import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, ChevronUp, Heart, PencilLine } from 'lucide-react'
import { SUBJECTS, wd, type Homework } from '../data'
import { Raw, StarShape, SubjectIcon, cx } from '../shared/ui'

export function StarPill({ n, size = 'md' }: { n: number; size?: 'md' | 'lg' }) {
  return (
    <span
      className={cx(
        'kid-label tnum inline-flex shrink-0 items-center gap-1 rounded-full bg-star-100 text-star-700',
        size === 'lg' ? 'h-10 px-4' : 'h-9 px-3',
      )}
      aria-label={`별 ${n}개`}
    >
      <StarShape size={20} stroke="#8A5A00" strokeWidth={1.2} />
      {n}
    </span>
  )
}

export function KidButton({
  children,
  onClick,
  variant = 'primary',
  className,
}: {
  children: React.ReactNode
  onClick?: () => void
  variant?: 'primary' | 'secondary' | 'ghost'
  className?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        'kid-label inline-flex min-h-14 items-center justify-center gap-2 rounded-[28px] px-6 transition-transform duration-100 active:scale-[0.96]',
        variant === 'primary' && 'bg-kp-500 text-white hover:bg-kp-600',
        variant === 'secondary' && 'bg-kcard text-gray-800 hover:bg-gray-100',
        variant === 'ghost' && 'text-gray-600 hover:bg-gray-100',
        className,
      )}
    >
      {children}
    </button>
  )
}

/** 숙제 카드 (스타일가이드 6.3) */
export function HomeworkCard({
  h,
  onCheck,
  showDate,
  onMove,
}: {
  h: Homework
  onCheck: (id: string, el: HTMLElement) => void
  showDate?: boolean
  onMove?: (dir: -1 | 1) => void
}) {
  const s = SUBJECTS[h.subject]
  // 아직 -> 다 했어로 바뀐 순간에만 반짝 효과를 낸다 (화면에 처음 나타날 때는 제외)
  const prev = useRef(h.done)
  const [just, setJust] = useState(false)
  useEffect(() => {
    if (!prev.current && h.done) {
      setJust(true)
      const t = setTimeout(() => setJust(false), 700)
      prev.current = h.done
      return () => clearTimeout(t)
    }
    prev.current = h.done
  }, [h.done])
  return (
    <div
      className={cx(
        'rounded-[28px] p-5 transition-colors duration-300',
        h.done ? 'bg-[#EEF8EA]' : 'bg-kcard',
        just && 'anim-card-pulse',
      )}
    >
      <div className="flex min-h-12 items-center gap-4">
        <button
          type="button"
          aria-pressed={h.done}
          aria-label={`${h.title}, ${h.done ? '다 했어. 누르면 아직이야로 바뀌어' : '아직 안 했어. 누르면 다 했어로 바뀌어'}`}
          onClick={(e) => onCheck(h.id, e.currentTarget)}
          className="relative -m-2 flex h-14 w-14 shrink-0 items-center justify-center rounded-full transition-transform duration-100 active:scale-90"
        >
          <span
            className={cx(
              'flex h-10 w-10 items-center justify-center rounded-full transition-all duration-200',
              h.done ? 'bg-done-fill' : 'border-[3px] border-gray-300 bg-white hover:border-kp-500',
            )}
          >
            {h.done && <Check size={26} color="#fff" strokeWidth={3.5} className={cx(just && 'anim-check-pop')} />}
          </span>
          {just && <span className="anim-ring pointer-events-none absolute h-10 w-10 rounded-full border-4 border-done-fill" aria-hidden />}
        </button>
        <SubjectIcon subject={h.subject} size={48} />
        <div className="min-w-0 flex-1">
          <div className={cx('kid-card truncate transition-colors duration-300', h.done ? 'text-gray-500 line-through decoration-done-fill decoration-[3px]' : 'text-gray-800')}><Raw>{h.title}</Raw></div>
          <div className="kid-body text-gray-600">
            {h.fromYesterday && !h.done && <span className="mr-2 inline-block rounded-full bg-kp-100 px-3 font-bold text-kp-700">어제 못 한 거</span>}
            {showDate && <span className="font-bold text-kp-600">{wd(h.date)}요일 · </span>}
            {[s.name, h.amount].filter(Boolean).join(' · ')}
          </div>
        </div>
        {h.done ? (
          <span className="kid-label flex shrink-0 items-center gap-1 text-done-text">다 했어!</span>
        ) : (
          <StarPill n={h.stars} />
        )}
        {onMove && !h.done && (
          <div className="flex shrink-0 flex-col">
            <button type="button" aria-label="위로 옮기기" onClick={() => onMove(-1)} className="flex h-7 w-9 items-center justify-center rounded-md text-gray-500 active:bg-gray-100">
              <ChevronUp size={20} />
            </button>
            <button type="button" aria-label="아래로 옮기기" onClick={() => onMove(1)} className="flex h-7 w-9 items-center justify-center rounded-md text-gray-500 active:bg-gray-100">
              <ChevronDown size={20} />
            </button>
          </div>
        )}
      </div>
      {h.note && (
        <div className="kid-body mt-3 ml-[68px] flex gap-2 rounded-[16px] bg-kp-50 px-4 py-3 text-gray-800">
          <PencilLine size={22} className="mt-[3px] shrink-0 text-kp-600" />
          <span>
            {h.note.from}가 {h.note.kind === 'redo' ? '다시 보자고 했어' : '완료로 해 줬어'}:{' '}
            <b className="font-bold">"{h.note.text}"</b>
          </span>
        </div>
      )}
      {h.cheer && (
        <div className="anim-pop kid-body relative mt-3 ml-[68px] flex gap-2 rounded-[16px] bg-star-100 px-4 py-3 text-gray-800">
          <span className="absolute -top-1.5 left-6 h-3 w-3 rotate-45 bg-star-100" />
          <Heart size={22} className="anim-heartbeat relative mt-[3px] shrink-0 text-[#B5316F]" fill="#B5316F" />
          <span className="relative">
            <b className="font-bold">{h.cheer.from}:</b> {h.cheer.text}
          </span>
        </div>
      )}
    </div>
  )
}

export function KidSection({ title, right, children }: { title: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="kid-card text-gray-800">{title}</h2>
        {right}
      </div>
      {children}
    </section>
  )
}
