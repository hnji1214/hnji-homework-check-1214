"use client"
import type { ReactNode, ButtonHTMLAttributes } from 'react'
import { AlertCircle, Bell, Check, ChevronLeft, Minus, Plus } from 'lucide-react'
import { useApp } from '../store'
import { cx } from '../shared/ui'

export type PScreen =
  | { id: 'home' }
  | { id: 'calendar' }
  | { id: 'homework'; date: string }
  | { id: 'checks'; date: string }
  | { id: 'rewards'; tab: 'exchange' | 'shop' | 'bonus' }
  | { id: 'report' }
  | { id: 'more' }
  | { id: 'points' }
  | { id: 'notifications' }
  | { id: 'intakeHistory' }
  | { id: 'intakeSettings' }

export type CheerTarget = { homeworkId?: string; date: string; label: string }

export type PCtx = {
  nav: (s: PScreen) => void
  back: () => void
  toast: (t: string) => void
  openCheer: (t: CheerTarget) => void
}

export function PHeader({ title, onBack, right, bell = true, nav }: { title: string; onBack?: () => void; right?: ReactNode; bell?: boolean; nav?: (s: PScreen) => void }) {
  const { notis } = useApp()
  const unread = notis.filter((n) => n.unread).length
  return (
    <header className="flex h-14 shrink-0 items-center gap-1 border-b border-gray-200 bg-white px-2">
      {onBack ? (
        <button onClick={onBack} className="flex h-11 items-center gap-0.5 rounded-[12px] pr-2 text-gray-800 hover:bg-gray-100" aria-label="뒤로">
          <ChevronLeft size={26} />
          <span className="t-h2 font-bold">{title}</span>
        </button>
      ) : (
        <h1 className="t-h2 px-2 font-bold text-gray-800">{title}</h1>
      )}
      <div className="ml-auto flex items-center gap-1">
        {right}
        {bell && nav && (
          <button onClick={() => nav({ id: 'notifications' })} className="relative flex h-11 w-11 items-center justify-center rounded-full text-gray-800 hover:bg-gray-100" aria-label={`알림 ${unread}개`}>
            <Bell size={24} />
            {unread > 0 && (
              <span className="t-badge absolute top-1.5 right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-sky-700 px-1 text-white">{unread}</span>
            )}
          </button>
        )}
      </div>
    </header>
  )
}

export function Card({ children, className, onClick }: { children: ReactNode; className?: string; onClick?: () => void }) {
  return (
    <div onClick={onClick} className={cx('rounded-[16px] border border-gray-200 bg-white p-4', onClick && 'cursor-pointer transition-colors hover:bg-gray-50', className)}>
      {children}
    </div>
  )
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'subtle' | 'danger' | 'ghost'; size?: 'sm' | 'md' | 'lg' }
export function Btn({ variant = 'primary', size = 'md', className, children, ...rest }: BtnProps) {
  return (
    <button
      type="button"
      {...rest}
      className={cx(
        't-strong inline-flex shrink-0 items-center justify-center gap-1.5 rounded-[12px] whitespace-nowrap transition duration-100 active:scale-[0.98] disabled:pointer-events-none',
        size === 'sm' && 'h-9 px-3 text-[15px]',
        size === 'md' && 'h-11 px-4',
        size === 'lg' && 'h-[52px] px-5',
        variant === 'primary' && 'bg-sky-700 text-white hover:bg-sky-800 disabled:bg-gray-200 disabled:text-gray-500',
        variant === 'secondary' && 'border border-sky-700 bg-white text-sky-700 hover:bg-sky-50',
        variant === 'subtle' && 'bg-gray-100 text-gray-800 hover:bg-gray-200',
        variant === 'danger' && 'bg-danger-text text-white hover:brightness-95',
        variant === 'ghost' && 'text-sky-700 hover:bg-sky-50',
        className,
      )}
    >
      {children}
    </button>
  )
}

export function Chip({ selected, onClick, children, className }: { selected?: boolean; onClick?: () => void; children: ReactNode; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cx(
        't-caption inline-flex h-10 shrink-0 items-center gap-1 rounded-[20px] px-3.5 font-semibold whitespace-nowrap transition-colors',
        selected ? 'border-2 border-sky-700 bg-sky-50 text-sky-700' : 'border border-gray-200 bg-white text-gray-600 hover:bg-gray-50',
        className,
      )}
    >
      {selected && <Check size={16} strokeWidth={3} />}
      {children}
    </button>
  )
}

export function Stepper({ value, min, max, onChange, unit, step = 1 }: { value: number; min: number; max: number; onChange: (v: number) => void; unit?: string; step?: number }) {
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={() => onChange(Math.max(min, value - step))}
        disabled={value <= min}
        aria-label="줄이기"
        className="flex h-11 w-11 items-center justify-center rounded-[12px] border border-gray-400 text-gray-800 hover:bg-gray-50 disabled:border-gray-200 disabled:text-gray-300"
      >
        <Minus size={20} />
      </button>
      <span className="t-h2 tnum min-w-10 text-center text-gray-800">{value}</span>
      <button
        type="button"
        onClick={() => onChange(Math.min(max, value + step))}
        disabled={value >= max}
        aria-label="늘리기"
        className="flex h-11 w-11 items-center justify-center rounded-[12px] border border-gray-400 text-gray-800 hover:bg-gray-50 disabled:border-gray-200 disabled:text-gray-300"
      >
        <Plus size={20} />
      </button>
      {unit && <span className="t-body text-gray-600">{unit}</span>}
    </div>
  )
}

export function Segmented<T extends string>({ options, value, onChange }: { options: { v: T; l: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="flex rounded-[12px] bg-gray-100 p-1" role="tablist">
      {options.map((o) => (
        <button
          key={o.v}
          role="tab"
          aria-selected={value === o.v}
          onClick={() => onChange(o.v)}
          className={cx('t-caption h-8 flex-1 rounded-[9px] px-3 font-semibold transition', value === o.v ? 'bg-white text-gray-800 shadow-card' : 'text-gray-600')}
        >
          {o.l}
        </button>
      ))}
    </div>
  )
}

export function Label({ children, required }: { children: ReactNode; required?: boolean }) {
  return (
    <label className="t-strong mb-2 block text-gray-800">
      {children}
      {required && <span className="ml-0.5 text-sky-700">*</span>}
    </label>
  )
}

export const inputCls =
  't-body h-12 w-full rounded-[12px] border border-gray-400 bg-white px-3.5 text-gray-800 placeholder:text-gray-500 outline-none focus:border-2 focus:border-sky-700 focus:px-[13px]'

export const inputErrCls = 'border-2! border-danger-text! px-[13px]'

/** 입력칸 바로 아래 오류 문구 (내용이 없으면 그리지 않는다) */
export function FieldError({ children }: { children?: ReactNode }) {
  if (!children) return null
  return (
    <p role="alert" className="t-caption mt-1.5 flex items-center gap-1 text-danger-text">
      <AlertCircle size={15} className="shrink-0" /> {children}
    </p>
  )
}
/** 글자 수가 넘으면 안내 문구, 아니면 빈 문자열 */
export const overText = (v: string, max: number) => (v.trim().length > max ? `${max}자까지 쓸 수 있어요 (지금 ${v.trim().length}자)` : '')

export function SectionHead({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <div className="mb-2 flex min-h-11 items-center justify-between">
      <h2 className="t-h2 text-gray-800">{title}</h2>
      {right}
    </div>
  )
}
