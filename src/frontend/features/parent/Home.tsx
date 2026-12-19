"use client"
import { useState } from 'react'
import { AlertCircle, Check, ChevronRight, Circle, Heart, Info, X } from 'lucide-react'
import { useApp } from '../store'
import { SUBJECTS, TODAY, josa, longDate, onDay, untilText } from '../data'
import { Raw, RewardIcon, StarShape, SubjectIcon } from '../shared/ui'
import { Btn, Card, PHeader, SectionHead, type PCtx } from './pui'
import { IntakeBox } from './Intake'
import { RejectSheet } from './sheets'
import { MoodFace } from '../shared/MoodFace'
import { Avatar } from '../shared/avatars'
import { moodName } from '@/lib/shared/moods'

export default function Home({ ctx }: { ctx: PCtx }) {
  const app = useApp()
  const [later, setLater] = useState<string[]>([])
  const [errors, setErrors] = useState<Record<string, boolean>>({})
  const [banner, setBanner] = useState(true)
  const [reject, setReject] = useState<string | null>(null)

  const todays = app.homework.filter((h) => onDay(h, TODAY) && !h.excluded)
  const doneN = todays.filter((h) => h.done).length
  const requests = app.exchanges.filter((e) => e.status === 'requested' && !later.includes(e.id))
  const rejectEx = app.exchanges.find((e) => e.id === reject)
  const rejectName = app.allRewards.find((r) => r.id === rejectEx?.rewardId)?.name ?? ''

  async function approve(id: string, now: boolean) {
    const r = await app.approveExchange(id, now)
    if (r === 'NOT_ENOUGH') setErrors((e) => ({ ...e, [id]: true }))
    else if (r === 'ok') ctx.toast(now ? '바로 줬어요. 완료 목록으로 옮겼어요' : '승인했어요. 줄 것 목록에 담았어요')
  }

  return (
    <>
      <PHeader title={app.familyName} nav={ctx.nav} />
      <div className="no-scrollbar flex-1 space-y-5 overflow-y-auto px-4 pt-5 pb-8">
        <div>
          <p className="t-caption text-gray-600">{longDate(TODAY)}</p>
          <p className="t-h1 mt-0.5 text-gray-800">
            오늘 숙제 {todays.length}개 중 <span className="text-done-text">{doneN}개</span> 완료했어요.
          </p>
        </div>

        {/* 아이가 고른 오늘의 기분 */}
        <div className="flex items-center gap-3 rounded-[16px] bg-gray-50 px-4 py-3">
          {app.todayMood ? (
            <>
              <span className="relative h-12 w-12 shrink-0">
                <MoodFace mood={app.todayMood.mood} size={48} />
                <span className="absolute -right-1 -bottom-1 rounded-full ring-2 ring-gray-50"><Avatar k={app.child.avatar} size={22} /></span>
              </span>
              <div className="min-w-0 flex-1">
                <p className="t-strong text-gray-800">
                  오늘 {app.child.name || '아이'}의 기분은 <span className="text-sky-700">{moodName(app.todayMood.mood)}</span>
                </p>
                {app.todayMood.memo && <p className="t-caption mt-0.5 text-gray-600">"{app.todayMood.memo}"</p>}
              </div>
            </>
          ) : (
            <>
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-gray-100 text-[22px] text-gray-400" aria-hidden>?</span>
              <p className="t-body flex-1 text-gray-600">{app.child.name || '아이'}가 아직 오늘 기분을 고르지 않았어요</p>
            </>
          )}
        </div>

        {banner && app.recentBonus?.unseen && app.recentBonus.result === 'ACHIEVED' && (
          <div className="flex items-start gap-2.5 rounded-[12px] bg-sky-50 px-4 py-3">
            <Info size={20} className="mt-0.5 shrink-0 text-sky-700" />
            <button onClick={() => ctx.nav({ id: 'rewards', tab: 'bonus' })} className="t-body flex-1 text-left text-gray-800">
              지난 기간 보너스 달성! <b className="font-semibold">{app.recentBonus.bonusPoints}포인트</b>가 지급됐어요
            </button>
            <button onClick={() => setBanner(false)} aria-label="닫기" className="-m-2 flex h-11 w-11 items-center justify-center text-gray-600">
              <X size={18} />
            </button>
          </div>
        )}

        {requests.map((e) => {
          const r = app.allRewards.find((x) => x.id === e.rewardId)
          if (!r) return null
          return (
            <div key={e.id} className="rounded-[16px] border-l-4 border-star-500 bg-star-100 p-4">
              <div>
                <button className="flex w-full items-center gap-3 text-left" onClick={() => setReject(e.id)}>
                  <RewardIcon icon={r.icon} size={44} />
                  <p className="t-body flex-1 text-gray-800">
                    {josa(app.child.name, '이', '가')} <b className="font-semibold">'{r.name}'</b>
                    {josa(r.name, '을', '를').slice(r.name.length)} 신청했어요.
                    <span className="t-caption ml-1 inline-flex items-center gap-0.5 font-semibold text-star-700">
                      <StarShape size={14} />
                      {e.stars}
                    </span>
                  </p>
                </button>
                {errors[e.id] && (
                  <p className="t-caption mt-3 flex items-center gap-1.5 text-danger-text">
                    <AlertCircle size={16} /> 포인트가 부족해요. 거절하거나 포인트를 조정해 주세요
                  </p>
                )}
                <div className="mt-3 flex gap-2">
                  <Btn variant="subtle" size="sm" className="bg-white/70" onClick={() => setLater((l) => [...l, e.id])}>
                    나중에
                  </Btn>
                  <div className="flex-1" />
                  <Btn variant="secondary" size="sm" onClick={() => approve(e.id, true)}>
                    바로 주기
                  </Btn>
                  <Btn size="sm" onClick={() => approve(e.id, false)}>
                    승인
                  </Btn>
                </div>
              </div>
            </div>
          )
        })}

        <IntakeBox ctx={ctx} />

        <section>
          <SectionHead
            title="오늘 숙제"
            right={
              <Btn variant="ghost" size="sm" onClick={() => ctx.nav({ id: 'checks', date: TODAY })}>
                전체 <ChevronRight size={16} />
              </Btn>
            }
          />
          {todays.length === 0 ? (
            <Card className="py-8 text-center">
              <p className="t-body text-gray-600">오늘은 숙제가 없어요.</p>
              <Btn className="mt-3" onClick={() => ctx.nav({ id: 'homework', date: TODAY })}>
                숙제 추가
              </Btn>
            </Card>
          ) : (
            <Card className="divide-y divide-gray-200 p-0">
              {todays.map((h) => (
                <div key={h.id} className="flex min-h-[64px] items-center gap-3 px-4 py-3">
                  <button className="flex flex-1 items-center gap-3 text-left" onClick={() => ctx.nav({ id: 'checks', date: TODAY })}>
                    <SubjectIcon subject={h.subject} size={40} />
                    <div className="min-w-0 flex-1">
                      <p className="t-strong truncate text-gray-800">
                        <span style={{ color: SUBJECTS[h.subject].fg }}>[{SUBJECTS[h.subject].name}]</span> <Raw>{h.title}</Raw> {h.amount}
                      </p>
                      {h.done ? (
                        <p className="t-caption flex items-center gap-1 text-done-text">
                          <Check size={15} strokeWidth={3} /> 완료 {h.doneAt} ({h.doneBy})
                        </p>
                      ) : (
                        <p className="t-caption flex items-center gap-1 text-gray-600">
                          <Circle size={13} strokeWidth={2.5} /> 아직{h.start && ` · ${untilText(h.date)}`}{h.moved && ` · ${h.moved}번 미뤄짐`}
                        </p>
                      )}
                    </div>
                  </button>
                  {h.done && (
                    <Btn variant="secondary" size="sm" onClick={() => ctx.openCheer({ homeworkId: h.id, date: TODAY, label: h.title })}>
                      <Heart size={15} /> 칭찬
                    </Btn>
                  )}
                </div>
              ))}
            </Card>
          )}
        </section>

        <div className="grid grid-cols-2 gap-3">
          <Card onClick={() => ctx.nav({ id: 'rewards', tab: 'bonus' })}>
            <p className="t-caption text-gray-600">이번 주 보너스</p>
            <p className="t-display tnum mt-1 text-gray-800">{app.week.rate}%</p>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-gray-200">
              <div className="h-full rounded-full bg-sky-700" style={{ width: `${app.week.rate}%` }} />
            </div>
            <p className="t-caption mt-2 text-gray-600">{app.week.remaining > 0 ? `${app.week.remaining}개 더 하면 달성` : '달성 조건 충족'}</p>
          </Card>
          <Card onClick={() => ctx.nav({ id: 'points' })}>
            <p className="t-caption text-gray-600">포인트</p>
            <p className="t-display tnum mt-1 flex items-center gap-1.5 text-gray-800">
              <StarShape size={24} stroke="#8A5A00" strokeWidth={1.2} />
              {app.balance}
            </p>
            <p className="t-caption mt-4 text-gray-600">사용 예정 {app.reserved}</p>
          </Card>
        </div>

        <Btn variant="secondary" size="lg" className="w-full" onClick={() => ctx.openCheer({ date: TODAY, label: '오늘 하루' })}>
          <Heart size={18} /> 오늘 칭찬 한마디 남기기
        </Btn>
      </div>

      <RejectSheet
        open={!!reject}
        name={rejectName}
        onClose={() => setReject(null)}
        onReject={async (note) => {
          const id = reject
          setReject(null)
          if (!id) return
          await app.rejectExchange(id, note)
          ctx.toast(`거절했어요. ${app.child.name}에게 알려 줄게요`)
        }}
      />
    </>
  )
}
