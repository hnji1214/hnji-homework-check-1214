"use client"
import { useState } from 'react'
import { ChevronLeft, Delete } from 'lucide-react'
import { useApp } from '../store'
import { Mascot, StarShape, cx } from '../shared/ui'
import { Avatar } from '../shared/avatars'

export default function KidLogin({ onLogin }: { onLogin: () => void }) {
  const { setMode, child, kidPin } = useApp()
  const [step, setStep] = useState<'profile' | 'pin'>('profile')
  const [pin, setPin] = useState('')
  const [wrong, setWrong] = useState(0)
  const [ok, setOk] = useState(false)

  function press(k: string) {
    if (ok || pin.length >= 4) return
    const next = pin + k
    setPin(next)
    if (next.length === 4) {
      if (next === kidPin) {
        setOk(true)
        setTimeout(onLogin, 600)
      } else {
        setTimeout(() => {
          setWrong((w) => w + 1)
          setPin('')
        }, 250)
      }
    }
  }

  return (
    <div className="relative flex h-full flex-col bg-kidbg">
      <div className="flex h-[72px] items-center justify-between px-6">
        {step === 'pin' ? (
          <button
            onClick={() => {
              setStep('profile')
              setPin('')
              setWrong(0)
            }}
            className="kid-label flex min-h-14 items-center gap-1 rounded-full pr-4 pl-2 text-gray-600 hover:bg-white"
          >
            <ChevronLeft size={32} /> 뒤로
          </button>
        ) : (
          <span />
        )}
        <button onClick={() => setMode('parent')} className="kid-label min-h-14 rounded-full px-4 text-gray-600 hover:bg-white">
          보호자 로그인
        </button>
      </div>

      {step === 'profile' ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-6 pb-24">
          <Mascot size={120} mood="hello" />
          <h1 className="kid-display text-gray-800">누가 숙제하러 왔어?</h1>
          <button
            onClick={() => setStep('pin')}
            className="mt-4 flex h-[240px] w-[220px] flex-col items-center justify-center gap-4 rounded-[28px] bg-white shadow-card ring-star-500 transition-all hover:ring-4 active:scale-[0.97]"
          >
            <Avatar k={child.avatar} size={128} />
            <span className="kid-title text-gray-800">{child.name}</span>
          </button>
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center gap-6 pt-6">
          <div className="flex items-center gap-3">
            <Avatar k={child.avatar} size={56} />
            <span className="kid-title text-gray-800">{child.name}</span>
          </div>
          <p className="kid-title text-gray-800">비밀번호 4개를 눌러 줘</p>
          <div key={wrong} className={cx('flex gap-5', wrong > 0 && 'anim-shake')} aria-label={`${pin.length}개 입력함`}>
            {Array.from({ length: 4 }, (_, i) => (
              <StarShape
                key={i}
                size={48}
                variant={i < pin.length ? 'full' : 'empty'}
                stroke="#8A5A00"
                strokeWidth={1}
                className={cx('transition-transform duration-200', i < pin.length && 'scale-110', ok && 'anim-bump')}
              />
            ))}
          </div>
          <p className="kid-body h-7 text-gray-800" aria-live="polite">
            {ok ? `반가워, ${child.name}!` : wrong > 0 ? '앗, 다시 한번 눌러 볼까?' : ''}
          </p>
          <div className="mt-2 grid grid-cols-3 gap-x-6 gap-y-4">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'].map((k, i) =>
              k === '' ? (
                <span key={i} />
              ) : (
                <button
                  key={i}
                  onClick={() => (k === 'del' ? setPin((p) => p.slice(0, -1)) : press(k))}
                  aria-label={k === 'del' ? '지우기' : k}
                  className={cx(
                    'flex h-[76px] w-[76px] items-center justify-center rounded-full bg-white text-gray-800 shadow-card transition-transform duration-100 active:scale-90 active:bg-star-100',
                    k === 'del' ? 'kid-label' : 'kid-key',
                  )}
                >
                  {k === 'del' ? <Delete size={30} className="text-gray-600" /> : k}
                </button>
              ),
            )}
          </div>
        </div>
      )}
    </div>
  )
}
