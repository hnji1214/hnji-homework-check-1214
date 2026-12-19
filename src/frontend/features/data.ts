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
/** 한국 시간 기준 오늘 (YYYY-MM-DD) */
export function kstToday() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
}
export const TODAY = kstToday()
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
  /** 기간 숙제의 시작하는 날. 이때 date 는 끝나는 날 (보호자 화면) */
  start?: string
  /** 완료한 날짜 (보호자 화면) */
  doneDate?: string
  /** 기간 숙제의 끝나는 날 (아이 화면) */
  until?: string
  /** 다른 날로 미룬 횟수 (보호자 화면) */
  moved?: number
  /** 어제 못 해서 오늘로 넘어온 숙제 (아이 화면) */
  fromYesterday?: boolean
  seriesId?: string
  cheer?: { id?: string; authorId?: string | null; from: string; text: string }
  note?: { from: string; text: string; kind: 'done' | 'redo' }
}
/** 숙제 자동 등록: 글·사진·말에서 찾은 후보. 승인해야 숙제가 된다 */
export type IntakeSource = 'TEXT' | 'PHOTO' | 'VOICE'
export type IntakeMode = 'AUTO' | 'ASK' | 'OFF'
export type Draft = {
  id: string
  intakeId: string
  source: IntakeSource
  subject: { id: string; name: string; color: string }
  title: string
  amount: string | null
  startDate: string | null
  dueDate: string
  points: number
  dateGuessed: boolean
  duplicate: boolean
  quote: string | null
  status: 'PENDING' | 'APPROVED' | 'REJECTED'
  autoApproved: boolean
  edited: boolean
  createdBy: string | null
  createdAt: string
  decidedBy: string | null
  decidedAt: string | null
  homework: { id: string; deleted: boolean; done: boolean } | null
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
export type DayCheer = { id: string; date: string; from: string; text: string; authorId?: string | null }

/** 그날 보여 줄 숙제인지: 기간 숙제는 시작하는 날부터 할 때까지 매일, 그리고 끝나는 날에 보인다 (서버 activeOn 과 같은 규칙) */
export const onDay = (h: Homework, d: string) => h.date === d || (!!h.start && h.start <= d && h.date > d && (!h.done || h.doneDate === d))
/** '금요일까지' 처럼 끝나는 날을 짧게 */
export function untilText(d: string) {
  if (d === TODAY) return '오늘까지'
  if (d === addDays(TODAY, 1)) return '내일까지'
  return d > TODAY && d < addDays(TODAY, 7) ? `${wd(d)}요일까지` : `${md(d)}까지`
}

/* ---------- API 응답 변환 보조 ---------- */
const NAME_TO_SUBJECT: Record<string, SubjectKey> = {
  국어: 'korean', 수학: 'math', 영어: 'english', 과학: 'science', 사회: 'social', 독서: 'reading', 학원: 'academy', 기타: 'etc',
}
/** 과목 색상 코드(기본 과목은 키와 동일) 또는 이름으로 화면 과목 키를 정한다. 모르면 기타 */
export function subjectKeyOf(s: { name: string; color?: string | null }): SubjectKey {
  if (s.color && s.color in SUBJECTS) return s.color as SubjectKey
  return NAME_TO_SUBJECT[s.name] ?? 'etc'
}
/** ISO 일시(+09:00) -> 날짜 / 시각 (일시 문자열의 한국 시간 부분을 그대로 사용) */
export const isoDate = (t: string) => t.slice(0, 10)
export const isoHm = (t: string) => t.slice(11, 16)
/** 완료 시각 표시. 숙제할 날과 다른 날에 체크했으면 날짜를 함께 적는다
 *  (전날 밤 미리 끝낸 숙제가 '21:30'만 보여 아직 오지 않은 시각처럼 읽히던 문제) */
export function checkedLabel(t: string, dueDate: string) {
  const d = isoDate(t)
  if (d === dueDate) return isoHm(t)
  const day = d === TODAY ? '오늘' : d === addDays(TODAY, -1) ? '어제' : mdShort(d)
  return `${day} ${isoHm(t)}`
}
export const mdHm = (t: string) => `${mdShort(isoDate(t))} ${isoHm(t)}`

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
