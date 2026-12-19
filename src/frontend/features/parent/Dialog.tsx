"use client"
// 확인·입력 창. window.confirm / prompt 는 앱 안 브라우저나 '대화상자 차단' 상태에서 창 없이 바로 취소로 끝나
// 버튼을 눌러도 반응이 없는 것처럼 보이므로 쓰지 않는다.
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { Btn, FieldError, inputCls, inputErrCls } from './pui'
import { cx } from '../shared/ui'

type ConfirmOpts = { title: string; body?: string; okLabel: string; danger?: boolean }
type PromptOpts = ConfirmOpts & { max: number; required?: boolean; initial?: string; placeholder?: string }
type Dialogs = { confirm: (o: ConfirmOpts) => Promise<boolean>; prompt: (o: PromptOpts) => Promise<string | null> }
type Open = { o: ConfirmOpts & Partial<PromptOpts>; input: boolean; done: (v: string | null) => void }

const Ctx = createContext<Dialogs | null>(null)
export function useDialog() {
  const v = useContext(Ctx)
  if (!v) throw new Error('DialogProvider missing')
  return v
}

export function DialogProvider({ children }: { children: ReactNode }) {
  const [cur, setCur] = useState<Open | null>(null)
  const open = (o: Open['o'], input: boolean) =>
    new Promise<string | null>((resolve) => setCur({ o, input, done: (v) => { setCur(null); resolve(v) } }))
  return (
    <Ctx.Provider value={{ confirm: async (o) => (await open(o, false)) !== null, prompt: (o) => open(o, true) }}>
      {children}
      {cur && <DialogView {...cur} />}
    </Ctx.Provider>
  )
}

function DialogView({ o, input, done }: Open) {
  const [v, setV] = useState(o.initial ?? '')
  const cancelRef = useRef<HTMLButtonElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    ;(input ? inputRef : cancelRef).current?.focus()
  }, [input])
  const over = input && !!o.max && v.trim().length > o.max
  const blocked = over || (input && !!o.required && !v.trim())
  return (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center px-6"
      onKeyDown={(e) => {
        if (e.key === 'Escape') done(null)
      }}
    >
      <div className="anim-fade absolute inset-0 bg-[rgba(31,41,55,0.5)]" onClick={() => done(null)} />
      <div role="alertdialog" aria-modal aria-label={o.title} className="anim-pop relative w-full max-w-[360px] rounded-[20px] bg-white p-5 shadow-pop">
        <p className="t-h2 whitespace-pre-wrap text-gray-800">{o.title}</p>
        {o.body && <p className="t-body mt-2 whitespace-pre-wrap text-gray-600">{o.body}</p>}
        {input && (
          <div className="mt-3">
            <input ref={inputRef} value={v} onChange={(e) => setV(e.target.value)} placeholder={o.placeholder} aria-label={o.title} aria-invalid={over} className={cx(inputCls, over && inputErrCls)} />
            <FieldError>{over && `${o.max}자까지 쓸 수 있어요 (지금 ${v.trim().length}자)`}</FieldError>
          </div>
        )}
        <div className="mt-5 flex gap-2">
          <button ref={cancelRef} type="button" onClick={() => done(null)} className="t-strong h-11 flex-1 rounded-[12px] bg-gray-100 text-gray-800 hover:bg-gray-200">
            취소
          </button>
          <Btn variant={o.danger ? 'danger' : 'primary'} className="flex-1 disabled:opacity-40" disabled={blocked} onClick={() => done(v.trim())}>
            {o.okLabel}
          </Btn>
        </div>
      </div>
    </div>
  )
}
