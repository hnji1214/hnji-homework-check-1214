"use client"
import { createContext, useContext, useState, type ReactNode } from 'react'
import type { AvatarKey } from './shared/avatars'
import {
  SEED_HOMEWORK,
  SEED_REWARDS,
  SEED_EXCHANGES,
  SEED_LEDGER,
  SEED_BALANCE,
  SEED_NOTIS,
  SEED_NEWS,
  SEED_DAY_CHEERS,
  TODAY,
  WEEK,
  josa,
  mdShort,
  nowTime,
  type Homework,
  type Reward,
  type Exchange,
  type Ledger,
  type LedgerType,
  type Noti,
  type News,
  type DayCheer,
} from './data'

export type Mode = 'parent' | 'kid'
export type ParentAuth = 'login' | 'signup' | 'reset' | 'invite' | 'onboarding' | 'in'
export type BonusRule = { enabled: boolean; period: 'week' | 'month'; criterion: 'rate' | 'count'; percent: number; points: number }

let uid = 100
const nextId = (p: string) => `${p}${++uid}`

function useAppState() {
  const [mode, setMode] = useState<Mode>('parent')
  const [homework, setHomework] = useState<Homework[]>(SEED_HOMEWORK)
  const [rewards, setRewards] = useState<Reward[]>(SEED_REWARDS)
  const [exchanges, setExchanges] = useState<Exchange[]>(SEED_EXCHANGES)
  const [balance, setBalance] = useState(SEED_BALANCE)
  const [ledger, setLedger] = useState<Ledger[]>(SEED_LEDGER)
  const [notis, setNotis] = useState<Noti[]>(SEED_NOTIS)
  const [news, setNews] = useState<News[]>(SEED_NEWS)
  const [dayCheers, setDayCheers] = useState<DayCheer[]>(SEED_DAY_CHEERS)
  const [bonus, setBonus] = useState<BonusRule>({ enabled: true, period: 'week', criterion: 'rate', percent: 80, points: 10 })
  const [largeText, setLargeText] = useState(false)
  const [parentAuth, setParentAuth] = useState<ParentAuth>('login')
  const [kidLoggedIn, setKidLoggedIn] = useState(false)
  const [child, setChild] = useState<{ name: string; avatar: AvatarKey }>({ name: '민지', avatar: 'bear' })
  const [familyName, setFamilyName] = useState('우리집')
  const [kidPin, setKidPin] = useState('1004')

  const reserved = exchanges.filter((e) => e.status === 'requested').reduce((s, e) => s + e.stars, 0)
  const available = balance - reserved

  const weekItems = homework.filter((h) => WEEK.includes(h.date))
  const counted = weekItems.filter((h) => !h.excluded)
  const weekDone = counted.filter((h) => h.done).length
  const weekTotal = counted.length
  const weekTarget = Math.ceil((weekTotal * bonus.percent) / 100)
  const week = {
    total: weekTotal,
    done: weekDone,
    excluded: weekItems.length - weekTotal,
    target: weekTarget,
    remaining: Math.max(0, weekTarget - weekDone),
    rate: weekTotal ? Math.round((weekDone / weekTotal) * 100) : 0,
  }

  const today = homework.filter((h) => h.date === TODAY && !h.excluded)
  const streak = 5 + (today.length > 0 && today.every((h) => h.done) ? 1 : 0)

  function addLedger(type: LedgerType, label: string, delta: number, by: string | undefined, kidVisible: boolean) {
    const after = balance + delta
    setBalance(after)
    setLedger((l) => [{ id: nextId('l'), date: TODAY, type, label, delta, after, by, kidVisible }, ...l])
  }
  const pushNews = (n: Omit<News, 'id' | 'unread'>) => setNews((l) => [{ ...n, id: nextId('k'), unread: true }, ...l])
  const pushNoti = (n: Omit<Noti, 'id' | 'unread' | 'time'>) =>
    setNotis((l) => [{ ...n, id: nextId('n'), unread: true, time: `${mdShort(TODAY)} ${nowTime()}` }, ...l])

  /** 아이 체크 (API-041). 체크 후 오늘 모두 완료 여부 반환 */
  function kidToggle(id: string) {
    const h = homework.find((x) => x.id === id)
    if (!h) return { done: false, allDone: false }
    const done = !h.done
    const next = homework.map((x) =>
      x.id === id ? { ...x, done, doneBy: done ? '민지' : undefined, doneAt: done ? nowTime() : undefined, note: done ? undefined : x.note } : x,
    )
    setHomework(next)
    if (done) addLedger('earn', h.title, h.stars, '민지', true)
    else addLedger('revoke', `${h.title} (체크 해제)`, -h.stars, '민지', false)
    const t = next.filter((x) => x.date === TODAY && !x.excluded)
    return { done, allDone: done && h.date === TODAY && t.every((x) => x.done) }
  }

  /** 보호자 체크 수정 (API-038) */
  function parentSetCheck(id: string, done: boolean, noteText: string) {
    const h = homework.find((x) => x.id === id)
    if (!h || h.done === done) return
    setHomework((l) =>
      l.map((x) =>
        x.id === id
          ? {
              ...x,
              done,
              doneBy: done ? '엄마' : undefined,
              doneAt: done ? nowTime() : undefined,
              note: noteText ? { from: '엄마', text: noteText, kind: done ? 'done' : 'redo' } : undefined,
            }
          : x,
      ),
    )
    if (done) {
      addLedger('earn', `${h.title} (엄마)`, h.stars, '엄마', true)
      pushNews({ kind: 'pencil', text: `엄마가 ${josa(h.title, '을', '를')} 완료로 해 줬어!`, sub: noteText ? `"${noteText}"` : undefined })
    } else {
      addLedger('revoke', `${h.title} (엄마)`, -h.stars, '엄마', false)
      pushNews({ kind: 'pencil', text: `엄마가 ${josa(h.title, '을', '를')} 다시 보자고 했어`, sub: noteText ? `"${noteText}"` : undefined })
    }
  }

  function excludeHomework(id: string, reason: string | undefined) {
    setHomework((l) => l.map((x) => (x.id === id ? { ...x, excluded: reason, done: reason ? false : x.done } : x)))
  }

  function addHomework(items: Omit<Homework, 'id' | 'done'>[]) {
    setHomework((l) => [...l, ...items.map((i) => ({ ...i, id: nextId('h'), done: false }))])
  }

  function addCheer(target: { homeworkId?: string; date: string }, text: string) {
    if (target.homeworkId) {
      setHomework((l) => l.map((x) => (x.id === target.homeworkId ? { ...x, cheer: { from: '엄마', text } } : x)))
    } else {
      setDayCheers((l) => [{ id: nextId('c'), date: target.date, from: '엄마', text }, ...l])
    }
    pushNews({ kind: 'heart', text: '엄마가 칭찬을 보냈어!', sub: `"${text}"` })
  }

  function requestExchange(rewardId: string) {
    const r = rewards.find((x) => x.id === rewardId)
    if (!r) return
    setExchanges((l) => [{ id: nextId('e'), rewardId, stars: r.stars, status: 'requested', requestedAt: `${mdShort(TODAY)} ${nowTime()}` }, ...l])
    pushNoti({ text: `민지가 '${r.name}'${josa(r.name, '을', '를').slice(r.name.length)} 신청했어요.`, to: 'exchange' })
  }

  function approveExchange(id: string, deliverNow: boolean): 'ok' | 'NOT_ENOUGH' {
    const e = exchanges.find((x) => x.id === id)
    const r = rewards.find((x) => x.id === e?.rewardId)
    if (!e || !r) return 'ok'
    if (balance < e.stars) return 'NOT_ENOUGH'
    addLedger('spend', r.name, -e.stars, '엄마', true)
    setExchanges((l) =>
      l.map((x) => (x.id === id ? { ...x, status: deliverNow ? 'delivered' : 'approved', handledBy: '엄마', handledAt: mdShort(TODAY) } : x)),
    )
    pushNews({ kind: 'gift', text: deliverNow ? `${josa(r.name, '을', '를')} 받았어!` : `${josa(r.name, '을', '를')} 곧 받을 수 있어!` })
    return 'ok'
  }
  function rejectExchange(id: string, note: string) {
    const e = exchanges.find((x) => x.id === id)
    const r = rewards.find((x) => x.id === e?.rewardId)
    setExchanges((l) => l.map((x) => (x.id === id ? { ...x, status: 'rejected', handledBy: '엄마', handledAt: mdShort(TODAY), note } : x)))
    if (r) pushNews({ kind: 'gift', text: `${r.name}: 다음에 하자고 했어`, sub: note ? `"${note}"` : undefined })
  }
  function deliverExchange(id: string) {
    const e = exchanges.find((x) => x.id === id)
    const r = rewards.find((x) => x.id === e?.rewardId)
    setExchanges((l) => l.map((x) => (x.id === id ? { ...x, status: 'delivered', handledAt: mdShort(TODAY) } : x)))
    if (r) pushNews({ kind: 'gift', text: `${josa(r.name, '을', '를')} 받았어!` })
  }

  function saveReward(r: Omit<Reward, 'id'> & { id?: string }) {
    if (r.id) setRewards((l) => l.map((x) => (x.id === r.id ? { ...x, ...r, id: x.id } : x)))
    else setRewards((l) => [...l, { ...r, id: nextId('r') }])
  }
  function deleteReward(id: string) {
    setRewards((l) => l.filter((x) => x.id !== id))
  }

  function adjustPoints(delta: number, reason: string, kidVisible: boolean) {
    addLedger(delta > 0 ? 'adjust' : 'revoke', reason, delta, '엄마', kidVisible && delta > 0)
    if (delta > 0 && kidVisible) pushNews({ kind: 'star', text: `엄마가 별 ${delta}개를 줬어!`, sub: `이유: ${reason}` })
  }

  const markNotisRead = () => setNotis((l) => l.map((n) => ({ ...n, unread: false })))
  const markNewsRead = () => setNews((l) => l.map((n) => ({ ...n, unread: false })))

  return {
    mode,
    setMode,
    homework,
    rewards,
    exchanges,
    balance,
    reserved,
    available,
    ledger,
    notis,
    news,
    dayCheers,
    bonus,
    setBonus,
    largeText,
    setLargeText,
    parentAuth,
    setParentAuth,
    kidLoggedIn,
    setKidLoggedIn,
    child,
    setChild,
    familyName,
    setFamilyName,
    kidPin,
    setKidPin,
    week,
    streak,
    kidToggle,
    parentSetCheck,
    excludeHomework,
    addHomework,
    addCheer,
    requestExchange,
    approveExchange,
    rejectExchange,
    deliverExchange,
    saveReward,
    deleteReward,
    adjustPoints,
    markNotisRead,
    markNewsRead,
  }
}

type AppState = ReturnType<typeof useAppState>
const Ctx = createContext<AppState | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  const value = useAppState()
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useApp() {
  const v = useContext(Ctx)
  if (!v) throw new Error('AppProvider missing')
  return v
}
