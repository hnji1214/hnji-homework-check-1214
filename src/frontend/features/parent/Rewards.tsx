"use client"
import { useEffect, useState } from 'react'
import { AlertCircle, AlertTriangle, Info, MoreHorizontal, Plus, Trash2 } from 'lucide-react'
import { useApp, type BonusRule } from '../store'
import { REWARD_ICONS, WEEK, mdShort, type Exchange, type Reward, type RewardIconKey } from '../data'
import { errText, http } from '@/lib/client/api'
import { RewardIcon, Sheet, StarShape, Switch, cx } from '../shared/ui'
import { Btn, Card, Chip, Label, PHeader, Stepper, FieldError, inputCls, inputErrCls, overText, type PCtx } from './pui'
import { useDialog } from './Dialog'
import { ActionSheet, RejectSheet } from './sheets'

type Tab = 'exchange' | 'shop' | 'bonus'

export default function Rewards({ ctx, tab: initial }: { ctx: PCtx; tab: Tab }) {
  const { exchanges } = useApp()
  const [tab, setTab] = useState<Tab>(initial)
  useEffect(() => setTab(initial), [initial])
  const pending = exchanges.filter((e) => e.status === 'requested').length

  return (
    <>
      <PHeader title="보상" nav={ctx.nav} />
      <div className="flex shrink-0 border-b border-gray-200 bg-white px-2" role="tablist">
        {(
          [
            { id: 'exchange', l: '교환 요청' },
            { id: 'shop', l: '상점 관리' },
            { id: 'bonus', l: '보너스' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cx(
              'relative flex h-12 flex-1 items-center justify-center gap-1.5',
              tab === t.id ? 't-strong text-sky-700' : 't-body text-gray-600',
            )}
          >
            {t.l}
            {t.id === 'exchange' && pending > 0 && (
              <span className="t-badge flex h-5 min-w-5 items-center justify-center rounded-full bg-sky-700 px-1 text-white">{pending}</span>
            )}
            {tab === t.id && <span className="absolute right-3 bottom-0 left-3 h-0.5 rounded-full bg-sky-700" />}
          </button>
        ))}
      </div>
      <div className="no-scrollbar flex-1 overflow-y-auto">
        {tab === 'exchange' && <ExchangeTab ctx={ctx} />}
        {tab === 'shop' && <ShopTab ctx={ctx} />}
        {tab === 'bonus' && <BonusTab ctx={ctx} />}
      </div>
    </>
  )
}

/* ---------- SCR-009 교환 요청 ---------- */
function ExchangeTab({ ctx }: { ctx: PCtx }) {
  const app = useApp()
  const dialog = useDialog()
  const [filter, setFilter] = useState<'all' | 'requested' | 'approved' | 'done'>('all')
  const [reject, setReject] = useState<Exchange | null>(null)
  const [errors, setErrors] = useState<Record<string, boolean>>({})
  const req = app.exchanges.filter((e) => e.status === 'requested')
  const appr = app.exchanges.filter((e) => e.status === 'approved')
  const done = app.exchanges.filter((e) => e.status === 'delivered' || e.status === 'rejected')
  const reward = (e: Exchange) => app.allRewards.find((r) => r.id === e.rewardId)
  const show = (k: typeof filter) => filter === 'all' || filter === k

  return (
    <div className="space-y-5 px-4 py-4 pb-8">
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
        <Chip selected={filter === 'all'} onClick={() => setFilter('all')}>
          전체
        </Chip>
        <Chip selected={filter === 'requested'} onClick={() => setFilter('requested')}>
          기다리는 신청 {req.length}
        </Chip>
        <Chip selected={filter === 'approved'} onClick={() => setFilter('approved')}>
          줄 것 {appr.length}
        </Chip>
        <Chip selected={filter === 'done'} onClick={() => setFilter('done')}>
          완료
        </Chip>
      </div>

      {show('requested') && (
        <section>
          <h2 className="t-h2 mb-2 text-gray-800">기다리는 신청</h2>
          {req.length === 0 ? (
            <Card className="t-body py-6 text-center text-gray-600">새 신청이 없어요</Card>
          ) : (
            <div className="space-y-3">
              {req.map((e) => {
                const r = reward(e)
                if (!r) return null
                return (
                  <div key={e.id} className="rounded-[16px] border-l-4 border-star-500 bg-star-100 p-4">
                    <div className="flex items-center gap-3">
                      <RewardIcon icon={r.icon} size={48} />
                      <div className="flex-1">
                        <p className="t-strong text-gray-800">{r.name}</p>
                        <p className="t-caption text-gray-600">{app.child.name} · {e.requestedAt} 신청</p>
                      </div>
                      <StarCount n={e.stars} />
                    </div>
                    {errors[e.id] && (
                      <p className="t-caption mt-3 flex items-center gap-1.5 text-danger-text">
                        <AlertCircle size={16} /> 포인트가 부족해요. 거절하거나 포인트를 조정해 주세요
                      </p>
                    )}
                    <div className="mt-3 flex gap-2">
                      <Btn variant="subtle" size="sm" className="bg-white/70" onClick={() => setReject(e)}>
                        거절
                      </Btn>
                      <div className="flex-1" />
                      <Btn
                        variant="secondary"
                        size="sm"
                        onClick={async () => {
                          const r = await app.approveExchange(e.id, true)
                          if (r === 'NOT_ENOUGH') setErrors((x) => ({ ...x, [e.id]: true }))
                          else if (r === 'ok') ctx.toast('바로 줬어요')
                        }}
                      >
                        바로 주기
                      </Btn>
                      <Btn
                        size="sm"
                        onClick={async () => {
                          const r = await app.approveExchange(e.id, false)
                          if (r === 'NOT_ENOUGH') setErrors((x) => ({ ...x, [e.id]: true }))
                          else if (r === 'ok') ctx.toast('승인했어요. 줄 것 목록에 담았어요')
                        }}
                      >
                        승인
                      </Btn>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>
      )}

      {show('approved') && (
        <section>
          <h2 className="t-h2 mb-2 text-gray-800">줄 것 (승인됨)</h2>
          {appr.length === 0 ? (
            <Card className="t-body py-6 text-center text-gray-600">줄 보상이 없어요</Card>
          ) : (
            <div className="space-y-3">
              {appr.map((e) => {
                const r = reward(e)
                if (!r) return null
                return (
                  <Card key={e.id}>
                    <div className="flex items-center gap-3">
                      <RewardIcon icon={r.icon} size={48} />
                      <div className="flex-1">
                        <p className="t-strong text-gray-800">{r.name}</p>
                        <p className="t-caption text-gray-600">
                          {e.handledBy} 승인 · {e.handledAt}
                        </p>
                      </div>
                      <StarCount n={e.stars} />
                    </div>
                    <Btn
                      variant="subtle"
                      className="mt-3 w-full"
                      onClick={async () => {
                        const reason = await dialog.prompt({ title: '승인을 취소하고 별을 돌려줄까요?', placeholder: '사유 (선택)', max: 30, okLabel: '승인 취소' })
                        if (reason === null) return
                        if (await app.cancelApprovedExchange(e.id, reason || undefined)) ctx.toast('취소했어요. 별을 돌려줬어요')
                      }}
                    >
                      승인 취소 (별 돌려주기)
                    </Btn>
                    <Btn
                      className="mt-2 w-full"
                      onClick={async () => {
                        await app.deliverExchange(e.id)
                        ctx.toast(`줬어요. ${app.child.name} 화면에 "받았어!"로 보여요`)
                      }}
                    >
                      줬어요
                    </Btn>
                  </Card>
                )
              })}
            </div>
          )}
        </section>
      )}

      {show('done') && (
        <section>
          <h2 className="t-h2 mb-2 text-gray-800">완료</h2>
          <Card className="divide-y divide-gray-200 p-0">
            {done.map((e) => {
              const r = reward(e)
              if (!r) return null
              return (
                <div key={e.id} className="flex min-h-14 items-center gap-3 px-4 py-2.5">
                  <RewardIcon icon={r.icon} size={32} />
                  <div className="flex-1">
                    <p className="t-body text-gray-800">{r.name}</p>
                    {e.note && <p className="t-caption text-gray-600">"{e.note}"</p>}
                  </div>
                  <span
                    className={cx(
                      't-caption rounded-full px-2.5 py-1 font-semibold',
                      e.status === 'delivered' ? 'bg-done-bg text-done-text' : 'bg-gray-100 text-gray-600',
                    )}
                  >
                    {e.handledAt} {e.status === 'delivered' ? '지급' : '거절'}
                  </span>
                </div>
              )
            })}
          </Card>
        </section>
      )}

      <RejectSheet
        open={!!reject}
        name={reject ? (reward(reject)?.name ?? '') : ''}
        onClose={() => setReject(null)}
        onReject={async (note) => {
          const target = reject
          setReject(null)
          if (!target) return
          await app.rejectExchange(target.id, note)
          ctx.toast(`거절했어요. ${app.child.name}에게 알려 줄게요`)
        }}
      />
    </div>
  )
}

function StarCount({ n }: { n: number }) {
  return (
    <span className="t-strong tnum inline-flex h-7 items-center gap-1 rounded-full bg-star-500 px-2.5 text-star-ink">
      <StarShape size={15} fill="#fff" stroke="#3D2E00" strokeWidth={1.5} />
      {n}
    </span>
  )
}

/* ---------- SCR-008 상점 관리 ---------- */
function ShopTab({ ctx }: { ctx: PCtx }) {
  const app = useApp()
  const dialog = useDialog()
  const [editing, setEditing] = useState<Partial<Reward> | null>(null)
  const [menu, setMenu] = useState<Reward | null>(null)

  return (
    <div className="px-4 py-4 pb-8">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="t-h2 text-gray-800">상품 {app.rewards.length}개</h2>
        <Btn size="sm" onClick={() => setEditing({ icon: 'game', stars: 10 })}>
          <Plus size={16} /> 추가
        </Btn>
      </div>
      <Card className="divide-y divide-gray-200 p-0">
        {app.rewards.map((r) => {
          const waiting = app.exchanges.filter((e) => e.rewardId === r.id && e.status === 'requested').length
          return (
            <div key={r.id} className="flex min-h-[68px] items-center gap-3 px-4 py-2">
              <button className="flex flex-1 items-center gap-3 text-left" onClick={() => setEditing(r)}>
                <span className={cx(r.soldOut && 'opacity-50')}>
                  <RewardIcon icon={r.icon} size={44} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="t-strong flex items-center gap-1.5 text-gray-800">
                    {r.name}
                    {r.soldOut && <span className="t-badge rounded-full bg-gray-100 px-2 py-0.5 text-gray-600">품절</span>}
                  </p>
                  {waiting > 0 ? <p className="t-caption text-sky-700">신청 대기 {waiting}</p> : r.desc && <p className="t-caption truncate text-gray-600">{r.desc}</p>}
                </div>
              </button>
              <StarCount n={r.stars} />
              <button onClick={() => setMenu(r)} className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full text-gray-600 hover:bg-gray-100" aria-label="더보기">
                <MoreHorizontal size={20} />
              </button>
            </div>
          )
        })}
      </Card>
      <p className="t-caption mt-3 text-center text-gray-600">길게 눌러 순서를 바꿀 수 있어요</p>

      <ActionSheet
        open={!!menu}
        onClose={() => setMenu(null)}
        title={menu?.name ?? ''}
        items={
          menu
            ? [
                { label: '수정', onClick: () => setEditing(menu) },
                {
                  label: menu.soldOut ? '판매 다시 시작' : '품절로 바꾸기',
                  onClick: async () => {
                    if (await app.saveReward({ ...menu, soldOut: !menu.soldOut })) ctx.toast(menu.soldOut ? '다시 판매해요' : '품절로 바꿨어요')
                  },
                },
                {
                  label: (
                    <>
                      <Trash2 size={18} /> 삭제
                    </>
                  ),
                  danger: true,
                  onClick: async () => {
                    if (app.exchanges.some((e) => e.rewardId === menu.id && e.status === 'requested')) {
                      ctx.toast('기다리는 신청이 있어요. 품절로 바꿔 주세요')
                      return
                    }
                    if (!(await dialog.confirm({ title: `'${menu.name}' 상품을 삭제할까요?`, okLabel: '삭제', danger: true }))) return
                    if (await app.deleteReward(menu.id)) ctx.toast('상품을 삭제했어요')
                  },
                },
              ]
            : []
        }
      />

      <RewardSheet
        value={editing}
        onClose={() => setEditing(null)}
        onSave={async (r) => {
          if (!(await app.saveReward(r))) return
          setEditing(null)
          ctx.toast(r.id ? '상품을 고쳤어요' : '상품을 추가했어요')
        }}
      />
    </div>
  )
}

function RewardSheet({ value, onClose, onSave }: { value: Partial<Reward> | null; onClose: () => void; onSave: (r: Omit<Reward, 'id'> & { id?: string }) => void }) {
  const [icon, setIcon] = useState<RewardIconKey>('game')
  const [name, setName] = useState('')
  const [stars, setStars] = useState(10)
  const [desc, setDesc] = useState('')
  const [soldOut, setSoldOut] = useState(false)
  useEffect(() => {
    if (!value) return
    setIcon(value.icon ?? 'game')
    setName(value.name ?? '')
    setStars(value.stars ?? 10)
    setDesc(value.desc ?? '')
    setSoldOut(!!value.soldOut)
  }, [value])
  const cashLike = /현금|용돈|돈|원$|만원|천원/.test(name)

  return (
    <Sheet
      open={!!value}
      onClose={onClose}
      title={value?.id ? '상품 수정' : '상품 추가'}
      footer={
        <Btn size="lg" className="w-full" disabled={!name.trim() || !!overText(name, 20) || !!overText(desc, 50)} onClick={() => onSave({ id: value?.id, icon, name: name.trim(), stars, desc: desc.trim() || undefined, soldOut })}>
          저장
        </Btn>
      }
    >
      <div className="space-y-5">
        <div>
          <Label>아이콘</Label>
          <div className="grid grid-cols-4 gap-2">
            {(Object.keys(REWARD_ICONS) as RewardIconKey[]).map((k) => (
              <button
                key={k}
                onClick={() => setIcon(k)}
                aria-pressed={icon === k}
                aria-label={REWARD_ICONS[k].label}
                className={cx('flex h-[68px] items-center justify-center rounded-[12px]', icon === k ? 'border-2 border-sky-700 bg-sky-50' : 'border border-gray-200')}
              >
                <RewardIcon icon={k} size={44} />
              </button>
            ))}
          </div>
        </div>
        <div>
          <Label required>이름</Label>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="예: 게임 30분" className={cx(inputCls, overText(name, 20) && inputErrCls)} />
          <FieldError>{overText(name, 20)}</FieldError>
          {cashLike && (
            <p className="t-caption mt-2 flex items-start gap-1.5 rounded-[12px] bg-warn-bg px-3 py-2.5 text-warn-text">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" /> 현금·용돈보다 함께하는 활동 보상을 추천해요
            </p>
          )}
        </div>
        <div>
          <Label required>필요한 별</Label>
          <Stepper value={stars} min={1} max={1000} onChange={setStars} unit="개" />
        </div>
        <div>
          <Label>설명</Label>
          <input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="예: 숙제 다 한 뒤에!" className={cx(inputCls, overText(desc, 50) && inputErrCls)} />
          <FieldError>{overText(desc, 50)}</FieldError>
        </div>
        <div className="flex min-h-11 items-center justify-between">
          <span className="t-strong text-gray-800">품절</span>
          <Switch on={soldOut} onChange={setSoldOut} label="품절" />
        </div>
      </div>
    </Sheet>
  )
}

/* ---------- SCR-007 보너스 규칙 ---------- */
function BonusTab({ ctx }: { ctx: PCtx }) {
  const app = useApp()
  const dialog = useDialog()
  const [draft, setDraft] = useState<BonusRule>(app.bonus)
  const [periods, setPeriods] = useState<{ id: string; start: string; end: string; rate: number | null; result: string; paidPoints: number }[]>([])
  const loadPeriods = () =>
    http
      .get<{ items: typeof periods }>('/api/bonus/periods?limit=10')
      .then((d) => setPeriods(d.items))
      .catch(() => {})
  useEffect(() => {
    void loadPeriods()
  }, [])
  const changed = JSON.stringify(draft) !== JSON.stringify(app.bonus)
  const set = (p: Partial<BonusRule>) => setDraft((d) => ({ ...d, ...p }))
  const summary =
    draft.criterion === 'rate'
      ? `${draft.period === 'week' ? '매주' : '매월'} 숙제의 ${draft.percent}%를 하면 포인트 ${draft.points}개를 더 줘요`
      : `${draft.period === 'week' ? '매주' : '매월'} 숙제를 ${draft.percent}개 하면 포인트 ${draft.points}개를 더 줘요`

  return (
    <div className="space-y-5 px-4 py-4 pb-8">
      <Card>
        <div className="flex min-h-11 items-center justify-between">
          <h2 className="t-h2 text-gray-800">보너스 규칙</h2>
          <Switch on={draft.enabled} onChange={(v) => set({ enabled: v })} label="보너스 규칙 사용" />
        </div>
        {!draft.enabled && <p className="t-caption mt-1 text-gray-600">보너스 규칙을 켜면 아이가 목표를 볼 수 있어요</p>}
        <div className={cx('mt-3 space-y-4 transition-opacity', !draft.enabled && 'pointer-events-none opacity-40')}>
          <div className="t-strong rounded-[12px] bg-sky-50 px-4 py-3 text-sky-800">{summary}</div>
          <Field label="기간">
            {(
              [
                ['week', '매주'],
                ['month', '매월'],
              ] as const
            ).map(([v, l]) => (
              <Chip key={v} selected={draft.period === v} onClick={() => set({ period: v })}>
                {l}
              </Chip>
            ))}
          </Field>
          <Field label="기준">
            <Chip selected={draft.criterion === 'rate'} onClick={() => set({ criterion: 'rate', percent: 80 })}>
              완수율
            </Chip>
            <Chip selected={draft.criterion === 'count'} onClick={() => set({ criterion: 'count', percent: 10 })}>
              완료 개수
            </Chip>
          </Field>
          <Field label={draft.criterion === 'rate' ? '목표' : '개수'}>
            <Stepper
              value={draft.percent}
              min={draft.criterion === 'rate' ? 50 : 1}
              max={draft.criterion === 'rate' ? 100 : 200}
              step={draft.criterion === 'rate' ? 5 : 1}
              onChange={(v) => set({ percent: v })}
              unit={draft.criterion === 'rate' ? '%' : '개'}
            />
          </Field>
          <Field label="보너스">
            <Stepper value={draft.points} min={1} max={100} onChange={(v) => set({ points: v })} unit="포인트" />
          </Field>
          {changed && app.bonus.enabled && (
            <p className="t-caption flex items-start gap-1.5 rounded-[12px] bg-sky-50 px-3 py-2.5 text-gray-800">
              <Info size={16} className="mt-0.5 shrink-0 text-sky-700" /> 다음 기간부터 바뀌어요. 이번 기간은 지금 규칙을 써요.
            </p>
          )}
          <Btn
            size="lg"
            className="w-full"
            disabled={!changed}
            onClick={async () => {
              await app.setBonus(draft)
              ctx.toast('보너스 규칙을 저장했어요')
              void loadPeriods()
            }}
          >
            저장
          </Btn>
        </div>
      </Card>

      <Card>
        <div className="flex items-baseline justify-between">
          <h2 className="t-h2 text-gray-800">이번 주 진행</h2>
          <span className="t-caption tnum text-gray-600">
            {mdShort(WEEK[0])} ~ {mdShort(WEEK[6])}
          </span>
        </div>
        <div className="mt-3 flex items-center gap-3">
          <div className="relative h-3 flex-1 overflow-hidden rounded-full bg-gray-200">
            <div className="h-full rounded-full bg-sky-700 transition-all duration-300" style={{ width: `${app.week.rate}%` }} />
            <span className="absolute top-0 h-full w-0.5 bg-gray-800" style={{ left: `${app.bonus.percent}%` }} aria-hidden />
          </div>
          <span className="t-h2 tnum text-gray-800">{app.week.rate}%</span>
        </div>
        <p className="t-caption tnum mt-2 text-gray-600">
          {app.week.total}개 중 {app.week.done}개 완료 · 제외 {app.week.excluded} · {app.week.remaining > 0 ? `${app.week.remaining}개 남음` : '달성!'}
        </p>
      </Card>

      <Card className="p-0">
        <h2 className="t-h2 px-4 pt-4 pb-1 text-gray-800">지난 결과</h2>
        <ul className="divide-y divide-gray-200">
          {periods.length === 0 && <li className="t-body px-4 py-6 text-center text-gray-600">아직 판정된 결과가 없어요</li>}
          {periods.map((b) => (
            <li key={b.id} className="flex min-h-14 items-center gap-3 px-4">
              <span className="t-body tnum w-28 text-gray-800">
                {mdShort(b.start)}~{mdShort(b.end)}
              </span>
              <span className="t-body tnum flex-1 text-gray-600">{b.rate == null ? '-' : `${Math.round(b.rate)}%`}</span>
              {b.result === 'ACHIEVED' ? (
                <span className="t-caption rounded-full bg-done-bg px-2.5 py-1 font-semibold text-done-text">달성 +{b.paidPoints}</span>
              ) : b.result === 'NO_HOMEWORK' ? (
                <span className="t-caption rounded-full bg-gray-100 px-2.5 py-1 font-semibold text-gray-600">숙제 없음</span>
              ) : (
                <span className="t-caption rounded-full bg-gray-100 px-2.5 py-1 font-semibold text-gray-600">미달성</span>
              )}
              <button
                className="t-caption min-h-11 px-1 font-semibold text-gray-600"
                onClick={async () => {
                  if (!(await dialog.confirm({ title: '지금 숙제 기록으로 이 기간을 다시 판정할까요?', okLabel: '재판정' }))) return
                  try {
                    const r = await http.post<{ changed: boolean }>(`/api/bonus/periods/${b.id}/rejudge`)
                    await loadPeriods()
                    await app.reloadPoints()
                    app.say(r.changed ? '다시 판정했어요. 결과가 바뀌었어요' : '다시 판정했어요. 결과는 그대로예요')
                  } catch (e) {
                    app.say(errText(e))
                  }
                }}
              >
                재판정
              </button>
              {b.result !== 'NO_HOMEWORK' && (
                <button
                  className="t-caption min-h-11 px-1 font-semibold text-sky-700"
                  onClick={async () => {
                    const pay = b.result !== 'ACHIEVED'
                    const reason = await dialog.prompt({ title: `${pay ? '보너스를 지급' : '보너스를 회수'}하는 사유를 적어 주세요`, placeholder: '사유', max: 30, required: true, okLabel: pay ? '지급' : '회수' })
                    if (!reason) return
                    try {
                      await http.post(`/api/bonus/periods/${b.id}/override`, { action: pay ? 'PAY' : 'REVOKE', reason })
                      await loadPeriods()
                      await app.reloadPoints()
                      app.say(pay ? '보너스를 지급했어요' : '보너스를 회수했어요')
                    } catch (e) {
                      app.say(errText(e))
                    }
                  }}
                >
                  {b.result === 'ACHIEVED' ? '회수' : '지급'}
                </button>
              )}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <span className="t-strong w-14 shrink-0 text-gray-800">{label}</span>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  )
}
