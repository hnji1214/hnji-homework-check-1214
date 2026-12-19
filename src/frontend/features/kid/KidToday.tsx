"use client"
import { useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { useApp } from '../store'
import { TODAY, WEEK, addDays, dayNum, wd } from '../data'
import { Laurel, Mascot, StarShape, cx } from '../shared/ui'
import { HomeworkCard, KidSection } from './parts'
import CheerChat from './CheerCard'
import MoodCard from './MoodCard'
import type { KidScreen } from './KidApp'

export default function KidToday({ onCheck, undoable, go }: { onCheck: (id: string, el: HTMLElement) => void; undoable: string | null; go: (s: KidScreen) => void }) {
  const { homework, week, bonusProg, kidWeek, streak } = useApp()
  const [openUpcoming, setOpenUpcoming] = useState(false)

  const todays = homework.filter((h) => h.date === TODAY && !h.excluded)
  const doneN = todays.filter((h) => h.done).length
  const left = todays.length - doneN
  // 내일 숙제만. 다 한 것은 빼되, 방금 누른 것은 되돌릴 수 있게 안내가 떠 있는 동안 남겨 둔다
  const upcoming = homework.filter((h) => h.date === addDays(TODAY, 1) && !h.excluded && (!h.done || h.id === undoable))

  const greeting =
    todays.length === 0
      ? '오늘은 숙제가 없어! 푹 쉬자'
      : left === 0
        ? '오늘 숙제 다 했다! 대단해!'
        : doneN === 0
          ? `오늘 숙제 ${todays.length}개! 어떤 것부터 할까?`
          : left === 1
            ? '이제 딱 1개 남았어!'
            : `벌써 ${doneN}개 했네! ${left}개만 더 해 볼까?`

  // 보너스 진행 (StarProgress 7칸). 달성 가능 여부는 서버가 계산한다
  const bonusOn = !!bonusProg?.enabled
  const filled = week.target ? Math.min(7, Math.floor((week.done / week.target) * 7)) : 0
  const bonusText =
    week.remaining === 0
      ? `보너스 조건 달성! 기간이 끝나면 별 ${bonusProg?.bonusPoints ?? 0}개가 들어와`
      : bonusProg?.achievable === false
        ? '이번 주도 끝까지 해 보자!'
        : `이번 주 보너스까지 숙제 ${week.remaining}개 남았어!`

  const dayState = (d: string) => {
    const st = kidWeek.find((x) => x.date === d)?.state
    return st === 'full' || st === 'half' ? st : null
  }

  return (
    // 세로: 인사 → 숙제 → 나머지. 가로 태블릿: 왼쪽에 숙제, 오른쪽에 나머지를 두어 숙제가 첫 화면에 보이게
    <div className="space-y-6 lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:grid-rows-[auto_1fr] lg:gap-6 lg:space-y-0">
      <div className="space-y-6 lg:col-start-2">
      {/* 받은 칭찬: 알림함이 아니라 첫 화면에서 바로 보이게 */}
      <CheerChat left={left} />

      {/* 인사 + 주간 띠 */}
      <section className="overflow-hidden rounded-[28px] bg-kcard">
        <div className="flex items-center gap-4 bg-gradient-to-br from-kp-100 to-kp-50 px-6 py-5">
          <Mascot size={72} mood={left === 0 && todays.length > 0 ? 'celebrate' : 'hello'} className={left === 0 && todays.length > 0 ? 'anim-jump' : ''} />
          <p className="kid-title text-gray-800">{greeting}</p>
        </div>
        <div className="grid grid-cols-7 gap-1 px-4 py-4" aria-label="이번 주">
          {WEEK.map((d) => {
            const isToday = d === TODAY
            const st = dayState(d)
            return (
              <div key={d} className="flex flex-col items-center gap-1.5">
                <span className={cx('kid-label', isToday ? 'text-gray-800' : 'text-gray-600')}>{wd(d)}</span>
                <span
                  className={cx(
                    'kid-label tnum flex h-10 w-10 items-center justify-center rounded-full',
                    isToday ? 'bg-kp-500 font-extrabold text-white' : 'text-gray-600',
                  )}
                  aria-current={isToday ? 'date' : undefined}
                >
                  {dayNum(d)}
                </span>
                <span className="flex h-4 items-center">{st && <StarShape size={16} variant={st} />}</span>
              </div>
            )
          })}
        </div>
      </section>

      {streak >= 2 && (
        <button
          onClick={() => go('records')}
          className="kid-label flex items-center gap-2 rounded-full bg-star-100 py-1.5 pr-5 pl-2 text-star-ink transition-transform active:scale-[0.97]"
        >
          <Laurel size={36} key={streak} className="anim-laurel" />
          {streak}일 동안 쭉 해냈어!
        </button>
      )}

      </div>

      <div className="space-y-6 lg:col-start-1 lg:row-span-2 lg:row-start-1">
      {/* 숙제 카드 */}
      {todays.length > 0 ? (
        <KidSection title="오늘 숙제">
          <div className="space-y-4">
            {todays.map((h) => (
              <HomeworkCard key={h.id} h={h} onCheck={onCheck} />
            ))}
          </div>
        </KidSection>
      ) : (
        <div className="flex flex-col items-center gap-3 py-12 text-center">
          <Mascot size={96} mood="rest" />
          <p className="kid-card text-gray-800">오늘은 숙제가 없어! 푹 쉬자</p>
        </div>
      )}

      {/* 내일 숙제: 미리 해도 돼 */}
      {upcoming.length > 0 && (
        <section>
          <button
            onClick={() => setOpenUpcoming((v) => !v)}
            aria-expanded={openUpcoming}
            className="kid-card flex min-h-14 w-full items-center justify-between rounded-[28px] bg-kcard px-6 text-gray-800"
          >
            내일 숙제, 미리 해도 돼
            <ChevronDown size={28} className={cx('text-gray-600 transition-transform duration-200', openUpcoming && 'rotate-180')} />
          </button>
          {openUpcoming && (
            <div className="anim-fade mt-4 space-y-4">
              {upcoming.map((h) => (
                <HomeworkCard key={h.id} h={h} onCheck={onCheck} tomorrow />
              ))}
            </div>
          )}
        </section>
      )}

      </div>

      <div className="space-y-6 lg:col-start-2">
      {/* 오늘의 기분: 엄마 아빠 화면에도 보인다 */}
      <MoodCard />

      {/* 보너스 진행 */}
      {bonusOn && (
        <section className="rounded-[28px] bg-kcard p-6">
          <p className="kid-card text-gray-800">{bonusText}</p>
          <div className="mt-3 flex gap-2 lg:gap-0.5" role="img" aria-label={`보너스까지 별 7칸 중 ${filled}칸`}>
            {Array.from({ length: 7 }, (_, i) => (
              <StarShape key={i} size={44} variant={i < filled ? 'full' : 'empty'} stroke="#8A5A00" strokeWidth={1} />
            ))}
          </div>
        </section>
      )}

      <button
        onClick={() => go('weekly')}
        className="flex w-full items-center gap-4 rounded-[28px] bg-kcard p-5 text-left transition-transform active:scale-[0.98]"
      >
        <Mascot size={56} mood="cheer" />
        <span className="flex-1">
          <span className="kid-card block text-gray-800">이번 주 돌아보기</span>
          <span className="kid-body text-gray-600">내가 해낸 것을 모아 봤어</span>
        </span>
        <ChevronRight size={28} className="text-gray-600" />
      </button>
      </div>
    </div>
  )
}
