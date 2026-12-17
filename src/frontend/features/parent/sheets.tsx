"use client"
import { useEffect, useState, type ReactNode } from 'react'
import { useApp } from '../store'
import { Sheet, cx } from '../shared/ui'
import { Btn, Chip, inputCls, type CheerTarget } from './pui'

const CHEER_CHIPS = ['오늘도 멋졌어!', '끝까지 해냈구나', '스스로 해서 대단해', '글씨가 반듯해졌네!', '집중하는 모습 최고야', '내일도 응원할게']

/** LYR-006 칭찬 한마디 */
export function CheerSheet({ target, onClose, onSent }: { target: CheerTarget | null; onClose: () => void; onSent: () => void }) {
  const { addCheer } = useApp()
  const [text, setText] = useState('')
  useEffect(() => setText(''), [target])
  return (
    <Sheet
      open={!!target}
      onClose={onClose}
      title="칭찬 한마디"
      footer={
        <Btn
          size="lg"
          className="w-full"
          disabled={!text.trim()}
          onClick={async () => {
            if (!target) return
            const ok = await addCheer({ homeworkId: target.homeworkId, date: target.date }, text.trim())
            onClose()
            if (ok) onSent()
          }}
        >
          보내기
        </Btn>
      }
    >
      <p className="t-body mb-4 text-gray-600">
        <b className="font-semibold text-gray-800">{target?.label}</b>에 남길 말을 골라 주세요
      </p>
      <div className="mb-4 flex flex-wrap gap-2">
        {CHEER_CHIPS.map((c) => (
          <Chip key={c} selected={text === c} onClick={() => setText(c)}>
            {c}
          </Chip>
        ))}
      </div>
      <div className="relative">
        <textarea
          value={text}
          maxLength={100}
          onChange={(e) => setText(e.target.value)}
          placeholder="직접 쓰기"
          rows={3}
          className={cx(inputCls, 'h-auto resize-none py-3')}
        />
        <span className="t-caption tnum absolute right-3 bottom-2 text-gray-500">{text.length}/100</span>
      </div>
    </Sheet>
  )
}

/** LYR-005 체크 수정 */
export function CheckEditSheet({
  open,
  title,
  toDone,
  onClose,
  onSave,
}: {
  open: boolean
  title: string
  toDone: boolean
  onClose: () => void
  onSave: (note: string) => void
}) {
  const childName = useApp().child.name
  const [note, setNote] = useState('')
  useEffect(() => setNote(''), [open])
  const chips = toDone ? ['잘했어!', '엄마가 확인했어'] : ['다시 한번 보자', '틀린 문제만 다시 풀어 보자']
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={toDone ? '완료로 바꿀까요?' : '아직으로 바꿀까요?'}
      footer={
        <div className="flex gap-2">
          <Btn variant="subtle" size="lg" className="flex-1" onClick={() => onSave('')}>
            건너뛰고 저장
          </Btn>
          <Btn size="lg" className="flex-1" disabled={!note.trim()} onClick={() => onSave(note.trim())}>
            저장
          </Btn>
        </div>
      }
    >
      <div className={cx('t-body mb-4 rounded-[12px] px-4 py-3', toDone ? 'bg-done-bg text-done-text' : 'bg-gray-100 text-gray-800')}>
        <b className="font-semibold">{title}</b> → {toDone ? '완료' : '아직'}
      </div>
      <p className="t-strong mb-2 text-gray-800">{childName}에게 한 줄 남기기 (선택)</p>
      <div className="mb-3 flex flex-wrap gap-2">
        {chips.map((c) => (
          <Chip key={c} selected={note === c} onClick={() => setNote(c)}>
            {c}
          </Chip>
        ))}
      </div>
      <input value={note} maxLength={50} onChange={(e) => setNote(e.target.value)} placeholder="예: 11번부터 다시 풀어 보자" className={inputCls} />
      <p className="t-caption mt-2 text-gray-600">남긴 말은 아이 화면의 숙제 카드에 함께 보여요.</p>
    </Sheet>
  )
}

/** LYR-010 교환 거절 */
export function RejectSheet({ open, name, onClose, onReject }: { open: boolean; name: string; onClose: () => void; onReject: (note: string) => void }) {
  const childName = useApp().child.name
  const [note, setNote] = useState('')
  useEffect(() => setNote(''), [open])
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="신청 거절"
      footer={
        <Btn size="lg" className="w-full" onClick={() => onReject(note.trim())}>
          거절하기
        </Btn>
      }
    >
      <p className="t-body mb-4 text-gray-600">
        <b className="font-semibold text-gray-800">{name}</b> 신청을 거절해요. 별은 그대로 돌아가요.
      </p>
      <p className="t-strong mb-2 text-gray-800">{childName}에게 한 줄 (선택)</p>
      <div className="mb-3 flex flex-wrap gap-2">
        {['이번 주말에 하자!', '숙제 다 하고 나서 하자', '다음 주에 같이 하자'].map((c) => (
          <Chip key={c} selected={note === c} onClick={() => setNote(c)}>
            {c}
          </Chip>
        ))}
      </div>
      <input value={note} maxLength={50} onChange={(e) => setNote(e.target.value)} placeholder="직접 쓰기" className={inputCls} />
    </Sheet>
  )
}

export function ActionSheet({ open, onClose, title, items }: { open: boolean; onClose: () => void; title: string; items: { label: ReactNode; onClick: () => void; danger?: boolean }[] }) {
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <ul className="-mx-2 pb-2">
        {items.map((it, i) => (
          <li key={i}>
            <button
              onClick={() => {
                it.onClick()
                onClose()
              }}
              className={cx('t-body flex min-h-14 w-full items-center gap-3 rounded-[12px] px-3 text-left hover:bg-gray-100', it.danger ? 'text-danger-text' : 'text-gray-800')}
            >
              {it.label}
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}
