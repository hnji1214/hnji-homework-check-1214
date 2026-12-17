"use client"
import { haptic, playSound } from '../shared/fx'
import { useState } from 'react'
import { Hourglass, PartyPopper } from 'lucide-react'
import { useApp } from '../store'
import { josa, type Reward } from '../data'
import { Mascot, RewardIcon, StarShape, cx } from '../shared/ui'
import { KidButton, StarPill } from './parts'

export default function KidShop({ toast }: { toast: (t: string) => void }) {
  const { rewards, allRewards, exchanges, available, reserved, requestExchange, cancelExchange, say } = useApp()
  const [confirm, setConfirm] = useState<Reward | null>(null)

  const pendingNames = exchanges
    .filter((e) => e.status === 'requested')
    .map((e) => allRewards.find((r) => r.id === e.rewardId)?.name)
    .filter(Boolean)

  const sorted = [...rewards].sort((a, b) => Number(!!a.soldOut) - Number(!!b.soldOut) || a.stars - b.stars)

  return (
    <div className="space-y-6">
      <section className="flex items-center gap-5 rounded-[28px] bg-white p-6 shadow-card">
        <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-star-100">
          <StarShape size={52} stroke="#8A5A00" strokeWidth={1} />
        </span>
        <div className="flex-1">
          <p className="kid-body text-gray-600">지금 쓸 수 있는 별</p>
          <p className="kid-display tnum text-star-700">
            {available}
            <span className="kid-card ml-1 text-gray-800">개</span>
          </p>
        </div>
        {reserved > 0 && (
          <div className="max-w-[260px] rounded-[16px] bg-sky-50 px-4 py-3">
            <p className="kid-label text-sky-700">곧 쓸 별 {reserved}개</p>
            <p className="kid-body text-gray-600">{pendingNames.join(', ')} 기다리는 중</p>
          </div>
        )}
      </section>

      {rewards.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-12 text-center">
          <Mascot size={96} mood="rest" />
          <p className="kid-card text-gray-800">아직 상점에 물건이 없어. 엄마 아빠에게 갖고 싶은 걸 말해 봐!</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4">
          {sorted.map((r) => {
            const pending = exchanges.find((e) => e.rewardId === r.id && e.status === 'requested')
            const approved = exchanges.find((e) => e.rewardId === r.id && e.status === 'approved')
            const need = r.stars - available
            return (
              <article
                key={r.id}
                className="relative flex min-h-[264px] flex-col items-center gap-3 rounded-[20px] bg-white p-5 text-center shadow-card"
              >
                <div className={cx('flex flex-col items-center gap-3', r.soldOut && 'opacity-60')}>
                  <RewardIcon icon={r.icon} size={88} />
                  <h3 className="kid-card text-gray-800">{r.name}</h3>
                  <StarPill n={r.stars} />
                </div>
                <div className="mt-auto w-full">
                  {r.soldOut ? (
                    <p className="kid-label py-3 text-gray-600">지금은 품절이야</p>
                  ) : pending ? (
                    <div className="space-y-1">
                      <span className="kid-label flex min-h-14 items-center justify-center gap-2 rounded-[28px] bg-sky-50 text-sky-700">
                        <Hourglass size={22} /> 엄마 아빠가 확인 중
                      </span>
                      <button
                        className="kid-label min-h-11 w-full text-gray-600 underline"
                        onClick={async () => {
                          if (await cancelExchange(pending.id)) say('신청을 취소했어. 별은 그대로야')
                        }}
                      >
                        신청 취소
                      </button>
                    </div>
                  ) : approved ? (
                    <span className="kid-label flex min-h-14 items-center justify-center gap-2 rounded-[28px] bg-done-bg text-done-text">
                      <PartyPopper size={22} /> 곧 받을 수 있어!
                    </span>
                  ) : need <= 0 ? (
                    <KidButton className="w-full" onClick={() => setConfirm(r)}>
                      바꾸고 싶어!
                    </KidButton>
                  ) : (
                    <div className="space-y-2 py-1">
                      <p className="kid-label text-gray-800">별 {need}개 더 모으면 돼!</p>
                      <div className="h-2 overflow-hidden rounded-full bg-star-100">
                        <div className="h-full rounded-full bg-star-500" style={{ width: `${Math.max(6, (available / r.stars) * 100)}%` }} />
                      </div>
                    </div>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      )}

      {/* LYR-101 교환 확인 */}
      {confirm && (
        <div className="absolute inset-0 z-40 flex items-center justify-center p-8">
          <div className="anim-fade absolute inset-0 bg-[rgba(31,41,55,0.4)]" onClick={() => setConfirm(null)} />
          <div role="dialog" aria-modal className="anim-pop relative flex w-full max-w-[480px] flex-col items-center gap-5 rounded-[28px] bg-white p-8 text-center shadow-pop">
            <RewardIcon icon={confirm.icon} size={112} />
            <p className="kid-title text-gray-800">
              {josa(confirm.name, '을', '를')}
              <br />별 {confirm.stars}개로 바꿀까?
            </p>
            <div className="flex w-full flex-col gap-3">
              <KidButton
                onClick={async () => {
                  const id = confirm.id
                  setConfirm(null)
                  const msg = await requestExchange(id)
                  if (msg) {
                    playSound('coin')
                    haptic(15)
                    toast(msg)
                  }
                }}
              >
                응, 바꿀래!
              </KidButton>
              <KidButton variant="secondary" onClick={() => setConfirm(null)}>
                아니, 더 모을래
              </KidButton>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
