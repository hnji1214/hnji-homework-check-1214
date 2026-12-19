"use client"
import { useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import { useApp } from '../store'
import { Sheet, cx } from '../shared/ui'
import { MoodFace } from '../shared/MoodFace'
import { KidButton } from './parts'
import { playSound, haptic } from '../shared/fx'
import { MOODS, moodName, type MoodKey } from '@/lib/shared/moods'

/** 오늘의 기분 카드: 고르면 엄마 아빠 화면에도 보인다 */
export default function MoodCard() {
  const { todayMood, setMoodOpen } = useApp()
  return (
    <button onClick={() => setMoodOpen(true)} className="flex w-full items-center gap-4 rounded-[28px] bg-kcard p-5 text-left transition-transform active:scale-[0.98]">
      {todayMood ? (
        <>
          <MoodFace mood={todayMood.mood} size={64} />
          <span className="min-w-0 flex-1">
            <span className="kid-card block text-gray-800">오늘 기분은 {moodName(todayMood.mood)}!</span>
            <span className="kid-body block truncate text-gray-600">{todayMood.memo || '엄마 아빠도 볼 수 있어'}</span>
          </span>
          <span className="kid-label shrink-0 rounded-full bg-white px-4 py-2 text-kp-600">바꾸기</span>
        </>
      ) : (
        <>
          <span className="flex -space-x-3">
            {(['happy', 'calm', 'sad'] as MoodKey[]).map((m) => (
              <span key={m} className="rounded-full ring-4 ring-[#f7f7f9]"><MoodFace mood={m} size={44} /></span>
            ))}
          </span>
          <span className="min-w-0 flex-1">
            <span className="kid-card block break-keep text-gray-800">오늘 기분은 어때?</span>
            <span className="kid-body block text-gray-600">눌러서 알려 줘</span>
          </span>
          <span className="kid-label shrink-0 rounded-full bg-kp-500 px-4 py-2 text-white">고르기</span>
        </>
      )}
    </button>
  )
}

/** 기분 고르는 시트 (화면 맨 위 얼굴, 오늘 카드 어디서 눌러도 이 시트가 열린다) */
export function MoodSheet() {
  const { todayMood, setMood, moodOpen: open, setMoodOpen } = useApp()
  const setOpen = setMoodOpen
  const [sel, setSel] = useState<MoodKey | null>(null)
  const [memo, setMemo] = useState('')
  const [busy, setBusy] = useState(false)

  const save = async () => {
    if (!sel || busy) return
    setBusy(true)
    const ok = await setMood(sel, memo)
    setBusy(false)
    if (ok) {
      playSound('coin')
      haptic(20)
      setOpen(false)
    }
  }

  // 시트가 열릴 때마다 현재 기분으로 맞춘다
  useEffect(() => {
    if (open) {
      setSel(todayMood?.mood ?? null)
      setMemo(todayMood?.memo ?? '')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  return (
    <>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        kid
        title="오늘 하루는 어땠어?"
        footer={
          <KidButton className="w-full" onClick={save}>
            {busy ? '저장하는 중…' : sel ? '등록하기' : '기분을 골라 줘'}
          </KidButton>
        }
      >
        <p className="kid-body mb-3 text-gray-600">고른 기분은 엄마 아빠에게도 보여.</p>
        <div className="grid grid-cols-5 gap-x-2 gap-y-3">
          {MOODS.map((m) => {
            const on = sel === m.key
            return (
              <button
                key={m.key}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  setSel(m.key)
                  haptic(10)
                }}
                className="flex flex-col items-center gap-1 transition-transform active:scale-90"
              >
                <span className={cx('flex h-[60px] w-[60px] items-center justify-center rounded-[20px] transition-all', on ? 'bg-kp-50 ring-[3px] ring-kp-500' : 'bg-kcard')}>
                  <MoodFace mood={m.key} size={46} />
                </span>
                <span className={cx('text-[14px] font-semibold', on ? 'text-kp-600' : 'text-gray-600')}>{m.name}</span>
              </button>
            )
          })}
        </div>
        <label className="mt-4 block">
          <span className="sr-only">한마디</span>
          <textarea
            value={memo}
            onChange={(e) => setMemo(e.target.value.slice(0, 100))}
            rows={2}
            placeholder="오늘 어땠는지 한마디 남겨도 돼 (안 써도 돼)"
            className="kid-body w-full resize-none rounded-[20px] bg-kcard px-4 py-3 text-gray-800 outline-none placeholder:text-gray-400 focus:ring-2 focus:ring-kp-500"
          />
        </label>
      </Sheet>
    </>
  )
}
