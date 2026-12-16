import type { LucideIcon } from 'lucide-react'
import {
  PencilLine,
  Calculator,
  Languages,
  FlaskConical,
  Globe,
  BookOpen,
  Backpack,
  Sparkles,
  Gamepad2,
  IceCreamCone,
  Popcorn,
  UtensilsCrossed,
  Trees,
  Book,
  Moon,
  Dices,
} from 'lucide-react'

/* ---------- 과목 (스타일가이드 3.4) ---------- */
export type SubjectKey = 'korean' | 'math' | 'english' | 'science' | 'social' | 'reading' | 'academy' | 'etc'

export const SUBJECTS: Record<SubjectKey, { name: string; fg: string; bg: string; icon: LucideIcon }> = {
  korean: { name: '국어', fg: '#C2570C', bg: '#FFEDDF', icon: PencilLine },
  math: { name: '수학', fg: '#1A64A8', bg: '#E3F1FC', icon: Calculator },
  english: { name: '영어', fg: '#6D3FC0', bg: '#F0E8FC', icon: Languages },
  science: { name: '과학', fg: '#0F7F73', bg: '#DDF5F2', icon: FlaskConical },
  social: { name: '사회', fg: '#8A5A00', bg: '#FFF4D6', icon: Globe },
  reading: { name: '독서', fg: '#B5316F', bg: '#FCE6F0', icon: BookOpen },
  academy: { name: '학원', fg: '#4A5A70', bg: '#E8ECF2', icon: Backpack },
  etc: { name: '기타', fg: '#7A5230', bg: '#F3E9DF', icon: Sparkles },
}
export const SUBJECT_ORDER: SubjectKey[] = ['korean', 'math', 'english', 'science', 'social', 'reading', 'academy', 'etc']

/* ---------- 보상 아이콘 (5.4) ---------- */
export type RewardIconKey = 'game' | 'icecream' | 'movie' | 'dinner' | 'park' | 'book' | 'moon' | 'dice'
export const REWARD_ICONS: Record<RewardIconKey, { icon: LucideIcon; fg: string; bg: string; label: string }> = {
  game: { icon: Gamepad2, fg: '#6D3FC0', bg: '#F0E8FC', label: '게임기' },
  icecream: { icon: IceCreamCone, fg: '#B5316F', bg: '#FCE6F0', label: '아이스크림' },
  movie: { icon: Popcorn, fg: '#C2570C', bg: '#FFEDDF', label: '팝콘' },
  dinner: { icon: UtensilsCrossed, fg: '#7A5230', bg: '#F3E9DF', label: '접시' },
  park: { icon: Trees, fg: '#0F7F73', bg: '#DDF5F2', label: '공원' },
  book: { icon: Book, fg: '#1A64A8', bg: '#E3F1FC', label: '책' },
  moon: { icon: Moon, fg: '#4A5A70', bg: '#E8ECF2', label: '달' },
  dice: { icon: Dices, fg: '#8A5A00', bg: '#FFF4D6', label: '주사위' },
}

/* ---------- 날짜 ---------- */
export const TODAY = '2027-01-14'
const WD = ['일', '월', '화', '수', '목', '금', '토']
export function parse(d: string) {
  const [y, m, dd] = d.split('-').map(Number)
  return new Date(y, m - 1, dd)
}
export function iso(dt: Date) {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${dt.getFullYear()}-${p(dt.getMonth() + 1)}-${p(dt.getDate())}`
}
export function addDays(d: string, n: number) {
  const dt = parse(d)
  dt.setDate(dt.getDate() + n)
  return iso(dt)
}
export const wd = (d: string) => WD[parse(d).getDay()]
export const dayNum = (d: string) => parse(d).getDate()
export const md = (d: string) => `${parse(d).getMonth() + 1}월 ${parse(d).getDate()}일`
export const mdShort = (d: string) => `${parse(d).getMonth() + 1}/${parse(d).getDate()}`
export const longDate = (d: string) => `${md(d)} ${wd(d)}요일`
export function weekOf(d: string) {
  const day = parse(d).getDay()
  const monday = addDays(d, day === 0 ? -6 : 1 - day)
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i))
}
export const WEEK = weekOf(TODAY)
export function nowTime() {
  const n = new Date()
  return `${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}`
}

/** 받침에 따라 조사 선택 (을/를, 이/가, 은/는, 으로/로) */
export function josa(word: string, withBatchim: string, without: string) {
  const code = word.charCodeAt(word.length - 1) - 0xac00
  if (code < 0 || code > 11171) return word + without
  return word + (code % 28 ? withBatchim : without)
}

/* ---------- 타입 ---------- */
export type Homework = {
  id: string
  subject: SubjectKey
  title: string
  amount?: string
  stars: number
  date: string
  done: boolean
  doneBy?: string
  doneAt?: string
  excluded?: string
  repeat?: boolean
  cheer?: { from: string; text: string }
  note?: { from: string; text: string; kind: 'done' | 'redo' }
}
export type Reward = { id: string; name: string; stars: number; icon: RewardIconKey; soldOut?: boolean; desc?: string }
export type ExchangeStatus = 'requested' | 'approved' | 'delivered' | 'rejected'
export type Exchange = {
  id: string
  rewardId: string
  stars: number
  status: ExchangeStatus
  requestedAt: string
  handledBy?: string
  handledAt?: string
  note?: string
}
export type LedgerType = 'earn' | 'spend' | 'adjust' | 'bonus' | 'revoke'
export type Ledger = {
  id: string
  date: string
  type: LedgerType
  label: string
  delta: number
  after: number
  by?: string
  kidVisible: boolean
}
export type Noti = { id: string; text: string; time: string; unread: boolean; to: 'exchange' | 'bonus' | 'family' | 'checks' }
export type NewsKind = 'heart' | 'gift' | 'star' | 'pencil'
export type News = { id: string; kind: NewsKind; text: string; sub?: string; unread: boolean }
export type DayCheer = { id: string; date: string; from: string; text: string }

/* ---------- 시드 데이터 ---------- */
let seq = 0
const hw = (p: Partial<Homework> & Pick<Homework, 'subject' | 'title' | 'date'>): Homework => ({
  id: `h${++seq}`,
  stars: 1,
  done: false,
  ...p,
})

export const SEED_HOMEWORK: Homework[] = [
  hw({ subject: 'math', title: '수학 익힘', amount: '1~10번', date: '2027-01-11', done: true, doneBy: '민지', doneAt: '17:20' }),
  hw({
    subject: 'korean',
    title: '받아쓰기 연습',
    amount: '3단원',
    date: '2027-01-11',
    done: true,
    doneBy: '아빠',
    doneAt: '20:10',
    note: { from: '아빠', text: '글씨 예쁘게 썼네!', kind: 'done' },
  }),
  hw({ subject: 'reading', title: '책 20쪽 읽기', date: '2027-01-11', stars: 2, done: true, doneBy: '민지', doneAt: '19:05', repeat: true }),
  hw({ subject: 'english', title: '영어 단어 10개', date: '2027-01-12', done: true, doneBy: '민지', doneAt: '16:40' }),
  hw({ subject: 'academy', title: '수학 학원 숙제', amount: '교재 12쪽', date: '2027-01-12', done: true, doneBy: '민지', doneAt: '18:30' }),
  hw({ subject: 'math', title: '연산 2쪽', date: '2027-01-13', excluded: '감기' }),
  hw({ subject: 'etc', title: '그림일기 쓰기', date: '2027-01-13', done: true, doneBy: '민지', doneAt: '17:55' }),
  hw({ subject: 'reading', title: '책 20쪽 읽기', date: '2027-01-13', stars: 2, done: true, doneBy: '민지', doneAt: '20:00', repeat: true }),
  hw({
    subject: 'math',
    title: '수학 익힘',
    amount: '11~20번',
    date: TODAY,
    note: { from: '엄마', text: '15번은 다시 풀어 보자', kind: 'redo' },
  }),
  hw({
    subject: 'korean',
    title: '받아쓰기 연습',
    amount: '4단원',
    date: TODAY,
    done: true,
    doneBy: '민지',
    doneAt: '16:30',
    cheer: { from: '할머니', text: '글씨가 반듯해졌네!' },
  }),
  hw({ subject: 'reading', title: '책 20쪽 읽기', date: TODAY, stars: 2, repeat: true }),
  hw({ subject: 'english', title: '영어 단어 10개', date: '2027-01-15' }),
  hw({ subject: 'science', title: '강낭콩 관찰 일지', date: '2027-01-15', stars: 2 }),
  hw({ subject: 'reading', title: '책 20쪽 읽기', date: '2027-01-16', stars: 2, repeat: true }),
]

export const SEED_REWARDS: Reward[] = [
  { id: 'r1', name: '게임 30분', stars: 20, icon: 'game', desc: '숙제 다 한 뒤에!' },
  { id: 'r2', name: '아이스크림', stars: 10, icon: 'icecream' },
  { id: 'r3', name: '영화 보기', stars: 40, icon: 'movie', soldOut: true },
  { id: 'r4', name: '원하는 저녁 메뉴', stars: 30, icon: 'dinner' },
  { id: 'r5', name: '새 책 고르기', stars: 5, icon: 'book' },
  { id: 'r6', name: '공원 가기', stars: 15, icon: 'park' },
]

export const SEED_EXCHANGES: Exchange[] = [
  { id: 'e1', rewardId: 'r1', stars: 20, status: 'requested', requestedAt: '1/13 19:00' },
  { id: 'e2', rewardId: 'r2', stars: 10, status: 'approved', requestedAt: '1/11 18:10', handledBy: '엄마', handledAt: '1/11' },
  { id: 'e3', rewardId: 'r3', stars: 40, status: 'delivered', requestedAt: '1/4 17:00', handledBy: '아빠', handledAt: '1/5' },
  { id: 'e4', rewardId: 'r1', stars: 20, status: 'rejected', requestedAt: '1/3 18:00', handledBy: '엄마', handledAt: '1/3', note: '이번 주말에 하자!' },
]

const ledgerRaw: Omit<Ledger, 'after' | 'id'>[] = [
  { date: '2027-01-14', type: 'earn', label: '받아쓰기 연습', delta: 1, by: '민지', kidVisible: true },
  { date: '2027-01-13', type: 'earn', label: '책 20쪽 읽기', delta: 2, by: '민지', kidVisible: true },
  { date: '2027-01-13', type: 'earn', label: '그림일기 쓰기', delta: 1, by: '민지', kidVisible: true },
  { date: '2027-01-12', type: 'earn', label: '수학 학원 숙제', delta: 1, by: '민지', kidVisible: true },
  { date: '2027-01-12', type: 'earn', label: '영어 단어 10개', delta: 1, by: '민지', kidVisible: true },
  { date: '2027-01-12', type: 'adjust', label: '동생을 도와줘서', delta: 5, by: '엄마', kidVisible: true },
  { date: '2027-01-11', type: 'earn', label: '책 20쪽 읽기', delta: 2, by: '민지', kidVisible: true },
  { date: '2027-01-11', type: 'earn', label: '받아쓰기 연습', delta: 1, by: '아빠', kidVisible: true },
  { date: '2027-01-11', type: 'earn', label: '수학 익힘', delta: 1, by: '민지', kidVisible: true },
  { date: '2027-01-11', type: 'spend', label: '아이스크림', delta: -10, by: '엄마', kidVisible: true },
  { date: '2027-01-11', type: 'bonus', label: '1/4~1/10 주간 보너스', delta: 10, kidVisible: true },
  { date: '2027-01-08', type: 'revoke', label: '연산 1쪽 (아빠)', delta: -1, by: '아빠', kidVisible: false },
]
export const SEED_BALANCE = 25
export const SEED_LEDGER: Ledger[] = (() => {
  let after = SEED_BALANCE
  return ledgerRaw.map((l, i) => {
    const row = { ...l, id: `l${i}`, after }
    after -= l.delta
    return row
  })
})()

export const SEED_NOTIS: Noti[] = [
  { id: 'n1', text: "민지가 '게임 30분'을 신청했어요.", time: '1/13 19:00', unread: true, to: 'exchange' },
  { id: 'n2', text: '지난주 보너스 달성! 10포인트가 지급됐어요.', time: '1/11 07:30', unread: true, to: 'bonus' },
  { id: 'n3', text: '할머니가 함께하게 됐어요.', time: '1/10', unread: false, to: 'family' },
  { id: 'n4', text: '민지 PIN이 잠겼어요. 3분 뒤 풀려요.', time: '1/9', unread: false, to: 'family' },
]

export const SEED_NEWS: News[] = [
  { id: 'k1', kind: 'heart', text: '할머니가 칭찬을 보냈어!', sub: '"글씨가 반듯해졌네!"', unread: true },
  { id: 'k2', kind: 'pencil', text: '엄마가 수학 익힘을 다시 보자고 했어', sub: '"15번은 다시 풀어 보자"', unread: false },
  { id: 'k3', kind: 'gift', text: '아이스크림을 곧 받을 수 있어!', unread: false },
  { id: 'k4', kind: 'star', text: '이번 주 보너스 별 10개!', unread: false },
]

export const SEED_DAY_CHEERS: DayCheer[] = [
  { id: 'c1', date: '2027-01-13', from: '할머니', text: '오늘도 멋졌어!' },
  { id: 'c2', date: '2027-01-12', from: '아빠', text: '꾸준히 하는 모습 최고야' },
  { id: 'c3', date: '2027-01-11', from: '엄마', text: '받아쓰기 다 맞았네!' },
]

/** 이번 주 이전 날짜의 월간 현황 (정적) */
export const PAST_MONTH: Record<string, 'all' | 'some' | 'none'> = {
  '2027-01-04': 'all',
  '2027-01-05': 'all',
  '2027-01-06': 'some',
  '2027-01-07': 'all',
  '2027-01-08': 'all',
}

/** 최근 8주 완수율 (마지막 주는 실시간으로 덮어씀) */
export const WEEKLY_RATES = [
  { label: '11/23', rate: 68 },
  { label: '11/30', rate: 85 },
  { label: '12/7', rate: 78 },
  { label: '12/14', rate: 91 },
  { label: '12/21', rate: 74 },
  { label: '12/28', rate: 71 },
  { label: '1/4', rate: 92 },
]

export const BONUS_HISTORY = [
  { range: '1/4~1/10', rate: 92, achieved: true, points: 10 },
  { range: '12/28~1/3', rate: 71, achieved: false, points: 0 },
  { range: '12/21~12/27', rate: 74, achieved: false, points: 0 },
  { range: '12/14~12/20', rate: 91, achieved: true, points: 10 },
]

export const PRAISES = [
  '우와, 하나 끝! 별 {n}개 받았어',
  '잘했어! 한 걸음 더 갔어',
  '짝짝짝! 끝까지 했네',
  '멋지다! 스스로 해냈어',
  '최고야! 별이 반짝반짝',
  '좋았어! 다음 것도 해 볼까?',
  '꾸준히 하는 모습 멋져',
  '해냈다! 정말 멋져',
  '집중력 최고야',
  '차근차근 잘하고 있어',
  '스스로 하는 멋진 친구!',
  '별 하나 더! 계속 가 보자',
]
