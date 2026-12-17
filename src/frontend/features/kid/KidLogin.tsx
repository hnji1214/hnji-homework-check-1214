"use client"
import { useState } from 'react'
import { ChevronLeft, Delete, Loader2 } from 'lucide-react'
import { useApp, type KidProfile } from '../store'
import { Mascot, StarShape, cx } from '../shared/ui'
import { Avatar } from '../shared/avatars'

export default function KidLogin() {
  const app = useApp()
  const { kidAuth, profiles, goParent, kidLogin } = app
  const [sel, setSel] = useState<KidProfile | null>(null)
  const [pin, setPin] = useState('')
  const [wrong, setWrong] = useState(0)
  const [msg, setMsg] = useState('')
  const [ok, setOk] = useState(false)
  const [busy, setBusy] = useState(false)

  async function press(k: string) {
    if (ok || busy || pin.length >= 4 || !sel) return
    const next = pin + k
    setPin(next)
    if (next.length < 4) return
    setBusy(true)
    const e = await kidLogin(sel.id, next)
    setBusy(false)
    if (!e) return setOk(true) // 성공하면 아이 화면으로 바뀐다
    setTimeout(() => {
      setWrong((w) => w + 1)
      setPin('')
      setMsg(e.kidMessage ?? '앗, 다시 한번 눌러 볼까?')
    }, 250)
  }

  const back = () => {
    setSel(null)
    setPin('')
    setWrong(0)
    setMsg('')
  }

  return (
    <div className="relative flex h-full flex-col bg-kidbg">
      <div className="flex h-[72px] items-center justify-between px-6">
        {sel ? (
          <button onClick={back} className="kid-label flex min-h-14 items-center gap-1 rounded-full pr-4 pl-2 text-gray-600 hover:bg-white">
            <ChevronLeft size={32} /> 뒤로
          </button>
        ) : (
          <span />
        )}
        <button onClick={goParent} className="kid-label min-h-14 rounded-full px-4 text-gray-600 hover:bg-white">
          보호자 로그인
        </button>
      </div>

      {kidAuth === 'boot' ? (
        <div className="flex flex-1 items-center justify-center pb-24">
          <Loader2 size={40} className="animate-spin text-gray-400" aria-label="불러오는 중" />
        </div>
      ) : kidAuth === 'nodevice' ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-5 px-8 pb-24 text-center">
          <Mascot size={120} mood="rest" />
          <h1 className="kid-display text-gray-800">아직 이 기기를 쓸 수 없어</h1>
          <p className="kid-body max-w-[420px] text-gray-600">엄마 아빠에게 이 기기를 아이 기기로 연결해 달라고 부탁해 줘!</p>
        </div>
      ) : !sel ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-6 pb-24">
          <Mascot size={120} mood="hello" />
          <h1 className="kid-display text-gray-800">누가 숙제하러 왔어?</h1>
          <div className="mt-4 flex flex-wrap justify-center gap-5">
            {profiles.map((p) => (
              <button
                key={p.id}
                onClick={() => setSel(p)}
                className="flex h-[240px] w-[220px] flex-col items-center justify-center gap-4 rounded-[28px] bg-white shadow-card ring-star-500 transition-all hover:ring-4 active:scale-[0.97]"
              >
                <Avatar k={p.avatar} size={128} />
                <span className="kid-title text-gray-800">{p.name}</span>
              </button>
            ))}
            {profiles.length === 0 && <p className="kid-body text-gray-600">아직 등록된 친구가 없어. 엄마 아빠에게 말해 줘!</p>}
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center gap-6 pt-6">
          <div className="flex items-center gap-3">
            <Avatar k={sel.avatar} size={56} />
            <span className="kid-title text-gray-800">{sel.name}</span>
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
          <p className="kid-body h-7 max-w-[520px] px-4 text-center text-gray-800" aria-live="polite">
            {ok ? `반가워, ${sel.name}!` : msg}
          </p>
          <div className="mt-2 grid grid-cols-3 gap-x-6 gap-y-4">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'].map((k, i) =>
              k === '' ? (
                <span key={i} />
              ) : (
                <button
                  key={i}
                  onClick={() => (k === 'del' ? setPin((p) => p.slice(0, -1)) : void press(k))}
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
