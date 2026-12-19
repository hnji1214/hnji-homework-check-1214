"use client"
// 앱 상태 저장소: 화면은 이전과 같은 모양(useApp)으로 쓰고, 데이터는 서버 API에서 가져온다.
// 변경 동작은 API를 호출한 뒤 필요한 부분만 다시 불러온다. 오류는 notice 로 모아 화면 토스트에 보여 준다.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ApiError, errText, http, isBusy } from '@/lib/client/api'
import type { AvatarKey } from './shared/avatars'
import type { MoodKey } from '@/lib/shared/moods'
import {
  REWARD_ICONS,
  TODAY,
  kstToday,
  WEEK,
  isoDate,
  checkedLabel,
  mdHm,
  SUBJECT_ORDER,
  mdShort,
  subjectKeyOf,
  type DayCheer,
  type Draft,
  type IntakeMode,
  type IntakeSource,
  type Exchange,
  type Homework,
  type Ledger,
  type LedgerType,
  type News,
  type NewsKind,
  type Noti,
  type Reward,
  type RewardIconKey,
  type SubjectKey,
} from './data'

export type ParentAuth = 'boot' | 'login' | 'signup' | 'reset' | 'invite' | 'onboarding' | 'in'
export type KidAuth = 'boot' | 'nodevice' | 'login' | 'in'
export type BonusRule = { enabled: boolean; period: 'week' | 'month'; criterion: 'rate' | 'count'; percent: number; points: number }
export type KidProfile = { id: string; name: string; avatar: AvatarKey; locked: boolean; lockedUntil: string | null }
export type KidCheer = { message: string; from: string; homeworkTitle: string | null; at: string }
export type KidHistory = { id: string; date: string; text: string; stars: number }

/* ---------- API 응답 모양 (필요한 필드만) ---------- */
type ApiSubject = { id: string; name: string; icon: string; color: string }
type ApiHw = {
  id: string
  subject: ApiSubject
  title: string
  amount: string | null
  startDate?: string | null
  dueDate: string
  points: number
  status: 'TODO' | 'DONE' | 'EXCLUDED'
  seriesId: string | null
  excludeReason: string | null
  checkedBy: { type: string; name: string } | null
  checkedAt: string | null
  moveCount?: number
}
type ApiPoints = { balance: number; reserved: number; available: number; debt?: number }
type ApiBonus = {
  enabled: boolean
  period?: { id: string; start: string; end: string }
  criteria?: { type: 'RATE' | 'COUNT'; value: number }
  bonusPoints?: number
  total?: number
  done?: number
  excluded?: number
  rate?: number | null
  remainingToGoal?: number
  achievable?: boolean
}
type ApiEx = {
  id: string
  reward: { id: string; name: string; emoji: string }
  cost: number
  status: string
  requestedAt: string
  processedBy: { name: string | null } | null
  processedAt: string | null
  messageToChild: string | null
}
type ApiReward = { id: string; name: string; cost: number; emoji: string; description: string | null; soldOut: boolean }
type ApiLedger = { id: string; type: string; requested: number; balanceAfter: number; reason: string; actor: { name: string | null }; createdAt: string }
type ApiNoti = { id: string; type: string; text: string; read: boolean; createdAt: string }
type ApiRule = { enabled: boolean; periodType: string; criteriaType: string; criteriaValue: number; bonusPoints: number }

/* ---------- 변환 ---------- */
const toHw = (h: ApiHw): Homework => ({
  id: h.id,
  subject: subjectKeyOf(h.subject),
  title: h.title,
  amount: h.amount || undefined,
  stars: h.points,
  start: h.startDate ?? undefined,
  date: h.dueDate,
  doneDate: h.status === 'DONE' && h.checkedAt ? isoDate(h.checkedAt) : undefined,
  done: h.status === 'DONE',
  doneBy: h.status === 'DONE' ? (h.checkedBy?.name ?? undefined) : undefined,
  doneAt: h.status === 'DONE' && h.checkedAt ? checkedLabel(h.checkedAt, h.dueDate) : undefined,
  excluded: h.status === 'EXCLUDED' ? h.excludeReason || '제외' : undefined,
  repeat: !!h.seriesId,
  seriesId: h.seriesId ?? undefined,
  moved: h.moveCount || undefined,
})

const iconOf = (emoji: string): RewardIconKey => (emoji in REWARD_ICONS ? (emoji as RewardIconKey) : 'game')
const toReward = (r: ApiReward): Reward => ({ id: r.id, name: r.name, stars: r.cost, icon: iconOf(r.emoji), soldOut: r.soldOut || undefined, desc: r.description || undefined })

const EX_STATUS: Record<string, Exchange['status'] | undefined> = {
  REQUESTED: 'requested',
  APPROVED: 'approved',
  DELIVERED: 'delivered',
  REJECTED: 'rejected',
  CANCELED_REFUNDED: 'rejected',
  CANCELED_BY_CHILD: undefined,
}
function toEx(e: ApiEx): Exchange | null {
  const status = EX_STATUS[e.status]
  if (!status) return null
  return {
    id: e.id,
    rewardId: e.reward.id,
    stars: e.cost,
    status,
    requestedAt: mdHm(e.requestedAt),
    handledBy: e.processedBy?.name ?? undefined,
    handledAt: e.processedAt ? mdShort(isoDate(e.processedAt)) : undefined,
    note: e.status === 'CANCELED_REFUNDED' ? e.messageToChild || '교환이 취소됐어요' : e.messageToChild || undefined,
  }
}

const LEDGER_SIGN: Record<string, number> = { HW_EARN: 1, HW_REVOKE: -1, BONUS: 1, BONUS_REVOKE: -1, EXCHANGE: -1, EXCHANGE_REFUND: 1, ADJUST_PLUS: 1, ADJUST_MINUS: -1 }
const LEDGER_TYPE: Record<string, LedgerType> = {
  HW_EARN: 'earn',
  HW_REVOKE: 'revoke',
  BONUS: 'bonus',
  BONUS_REVOKE: 'revoke',
  EXCHANGE: 'spend',
  EXCHANGE_REFUND: 'adjust',
  ADJUST_PLUS: 'adjust',
  ADJUST_MINUS: 'revoke',
}
const toLedger = (l: ApiLedger): Ledger => ({
  id: l.id,
  date: isoDate(l.createdAt),
  type: LEDGER_TYPE[l.type] ?? 'adjust',
  label: l.reason,
  delta: (LEDGER_SIGN[l.type] ?? 1) * l.requested,
  after: l.balanceAfter,
  by: l.actor?.name ?? undefined,
  kidVisible: ['HW_EARN', 'BONUS', 'EXCHANGE', 'EXCHANGE_REFUND', 'ADJUST_PLUS'].includes(l.type),
})

const NOTI_TO: Record<string, Noti['to']> = {
  EXCHANGE_REQUESTED: 'exchange',
  EXCHANGE_CANCELED_BY_CHILD: 'exchange',
  BONUS_RESULT: 'bonus',
  GUARDIAN_JOINED: 'family',
  PIN_LOCKED: 'family',
}
const toNoti = (n: ApiNoti): Noti => ({ id: n.id, text: n.text, time: mdHm(n.createdAt), unread: !n.read, to: NOTI_TO[n.type] ?? 'checks' })
const NEWS_KIND: Record<string, NewsKind> = { CHECK_CHANGED: 'pencil', CHEER: 'heart', POINTS_GIFT: 'star', BONUS_RESULT: 'star' }
const toNews = (n: ApiNoti): News => ({ id: n.id, kind: NEWS_KIND[n.type] ?? 'gift', text: n.text, unread: !n.read })

const toRule = (r: ApiRule | null | undefined): BonusRule =>
  r
    ? { enabled: r.enabled, period: r.periodType === 'MONTHLY' ? 'month' : 'week', criterion: r.criteriaType === 'COUNT' ? 'count' : 'rate', percent: r.criteriaValue, points: r.bonusPoints }
    : { enabled: false, period: 'week', criterion: 'rate', percent: 80, points: 10 }

type Week = { total: number; done: number; excluded: number; target: number; remaining: number; rate: number }
const weekFromBonus = (b: ApiBonus): Week => {
  const counted = (b.total ?? 0) - (b.excluded ?? 0)
  const target = b.criteria?.type === 'COUNT' ? b.criteria.value : Math.ceil((counted * (b.criteria?.value ?? 0)) / 100)
  return { total: counted, done: b.done ?? 0, excluded: b.excluded ?? 0, target, remaining: b.remainingToGoal ?? 0, rate: Math.round(b.rate ?? 0) }
}

export type ApiResult = ApiError | null
export type KidWeekDay = { date: string; state: 'full' | 'half' | 'empty' }

function useAppState() {
  const [largeText, setLargeText] = useState(false)
  const [parentAuth, setParentAuth] = useState<ParentAuth>('boot')
  const [kidAuth, setKidAuth] = useState<KidAuth>('boot')
  const [profiles, setProfiles] = useState<KidProfile[]>([])
  const [guardian, setGuardian] = useState<{ id: string; displayName: string; isOwner: boolean } | null>(null)
  const [familyName, setFamilyName] = useState('')
  const [inviteCode, setInviteCode] = useState<string | null>(null)
  const [child, setChild] = useState<{ id?: string; name: string; avatar: AvatarKey }>({ name: '', avatar: 'bear' })

  const [homework, setHomework] = useState<Homework[]>([])
  const [recentCheers, setRecentCheers] = useState<KidCheer[]>([])
  const [dayCheers, setDayCheers] = useState<DayCheer[]>([])
  const [rewards, setRewards] = useState<Reward[]>([])
  const [rewardSeen, setRewardSeen] = useState<Reward[]>([])
  const [exchanges, setExchanges] = useState<Exchange[]>([])
  const [balance, setBalance] = useState(0)
  const [reserved, setReserved] = useState(0)
  const [debt, setDebt] = useState(0)
  const [ledger, setLedger] = useState<Ledger[]>([])
  const [notis, setNotis] = useState<Noti[]>([])
  const [news, setNews] = useState<News[]>([])
  const [bonus, setBonusRule] = useState<BonusRule>(toRule(null))
  const [bonusProg, setBonusProg] = useState<ApiBonus | null>(null)
  const [streak, setStreak] = useState(0)
  const [recentBonus, setRecentBonus] = useState<{ result: string; bonusPoints: number; unseen: boolean } | null>(null)
  const [kidWeek, setKidWeek] = useState<KidWeekDay[]>([])
  const [moodOpen, setMoodOpen] = useState(false)
  const [todayMood, setTodayMood] = useState<{ mood: MoodKey; memo: string | null; updatedAt?: string } | null>(null)
  const [kidHistory, setKidHistory] = useState<KidHistory[]>([])
  const [notice, setNotice] = useState<{ text: string; seq: number } | null>(null)

  const [drafts, setDrafts] = useState<Draft[]>([])
  const [intakeModes, setIntakeModes] = useState<Record<IntakeSource, IntakeMode>>({ TEXT: 'ASK', PHOTO: 'ASK', VOICE: 'ASK' })
  const [intakeBusy, setIntakeBusy] = useState<IntakeSource | null>(null)

  const subjectIds = useRef<Partial<Record<SubjectKey, string>>>({})
  const [activeSubjects, setActiveSubjects] = useState<SubjectKey[]>(SUBJECT_ORDER)
  const ranges = useRef<[string, string][]>([])
  const noticeSeq = useRef(0)

  const available = Math.max(balance - reserved, 0)
  const clearNotice = useCallback(() => setNotice(null), [])
  const say = (text: string) => setNotice({ text, seq: ++noticeSeq.current })

  /** 오류를 문구로 알리고, 세션이 끝났으면 로그인 화면으로 보낸다 */
  function fail(e: unknown, kid = false) {
    if (e instanceof ApiError && e.status === 401 && e.code === 'UNAUTHORIZED') {
      if (kid) setKidAuth('login')
      else setParentAuth('login')
    }
    say(errText(e, kid))
  }
  const setPoints = (p: ApiPoints) => {
    setBalance(p.balance)
    setReserved(p.reserved)
    setDebt(p.debt ?? 0)
  }

  /* ===== 공통: 주간 요약(week) ===== */
  const week: Week = useMemo(() => {
    if (bonusProg?.enabled) return weekFromBonus(bonusProg)
    const items = homework.filter((h) => WEEK.includes(h.date))
    const counted = items.filter((h) => !h.excluded)
    const done = counted.filter((h) => h.done).length
    const target = Math.ceil((counted.length * bonus.percent) / 100)
    return {
      total: counted.length,
      done,
      excluded: items.length - counted.length,
      target,
      remaining: Math.max(0, target - done),
      rate: counted.length ? Math.round((done / counted.length) * 100) : 0,
    }
  }, [bonusProg, homework, bonus.percent])

  /* ===== 보호자: 불러오기 ===== */
  const fetchRange = useCallback(async (from: string, to: string) => {
    const d = await http.get<{
      days: { date: string; homeworks: ApiHw[]; cheers: { id: string; message: string; homeworkId: string | null; author: { id?: string | null; name: string } }[] }[]
      spanning?: ApiHw[]
    }>(`/api/homeworks?from=${from}&to=${to}`)
    const hws: Homework[] = []
    const dc: DayCheer[] = []
    for (const day of d.days) {
      const own = new Map<string, { id: string; authorId?: string | null; from: string; text: string }>()
      for (const c of day.cheers) {
        if (c.homeworkId) own.set(c.homeworkId, { id: c.id, authorId: c.author.id, from: c.author.name, text: c.message })
        else dc.push({ id: c.id, date: day.date, from: c.author.name, text: c.message, authorId: c.author.id })
      }
      for (const h of day.homeworks) hws.push({ ...toHw(h), cheer: own.get(h.id) })
    }
    hws.push(...(d.spanning ?? []).map(toHw))
    const got = new Set(hws.map((h) => h.id))
    const byDate = (a: { date: string }, b: { date: string }) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)
    setHomework((p) => [...p.filter((h) => !got.has(h.id) && (h.date < from || (h.start ?? h.date) > to)), ...hws].sort(byDate))
    setDayCheers((p) => [...p.filter((c) => c.date < from || c.date > to), ...dc].sort(byDate))
  }, [])

  /** 이 기간의 숙제를 (아직 없으면) 불러온다. 한 번에 최대 42일 */
  const ensureRange = useCallback(
    async (from: string, to: string) => {
      if (ranges.current.some(([a, b]) => a <= from && b >= to)) return
      ranges.current.push([from, to])
      try {
        await fetchRange(from, to)
      } catch (e) {
        ranges.current = ranges.current.filter(([a, b]) => !(a === from && b === to))
        fail(e)
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fetchRange],
  )

  const refreshHomework = useCallback(async () => {
    await Promise.all(ranges.current.map(([a, b]) => fetchRange(a, b)))
  }, [fetchRange])

  const loadHome = useCallback(async () => {
    const h = await http.get<{ points: ApiPoints; bonus: ApiBonus; recentJudgement: { result: string; bonusPoints: number; unseen: boolean } | null; todayMood?: { mood: MoodKey; memo: string | null; updatedAt: string } | null }>('/api/parent/home')
    setPoints(h.points)
    setBonusProg(h.bonus)
    setRecentBonus(h.recentJudgement)
    setTodayMood(h.todayMood ?? null)
  }, [])
  const loadRewards = useCallback(async () => {
    const r = await http.get<{ rewards: ApiReward[] }>('/api/rewards')
    setRewards(r.rewards.map(toReward))
  }, [])
  const loadExchanges = useCallback(async () => {
    const r = await http.get<{ items: ApiEx[] }>('/api/exchanges?status=REQUESTED,APPROVED,DELIVERED,REJECTED,CANCELED_REFUNDED&limit=50')
    setExchanges(r.items.map(toEx).filter((x): x is Exchange => !!x))
    setRewardSeen(r.items.map((e) => ({ id: e.reward.id, name: e.reward.name, stars: e.cost, icon: iconOf(e.reward.emoji), soldOut: true })))
  }, [])
  const loadLedger = useCallback(async () => {
    const r = await http.get<{ items: ApiLedger[] }>('/api/points/ledger?limit=50')
    setLedger(r.items.map(toLedger))
  }, [])
  const loadNotis = useCallback(async () => {
    const r = await http.get<{ items: ApiNoti[] }>('/api/notifications?limit=30')
    setNotis(r.items.map(toNoti))
  }, [])
  /** 승인 대기 숙제. 실패해도 나머지 화면은 그대로 뜨게 둔다 (다음 동기화가 맞춘다) */
  const loadDrafts = useCallback(async () => {
    try {
      const r = await http.get<{ items: Draft[]; modes: Record<IntakeSource, IntakeMode> }>('/api/homework-drafts')
      setDrafts(r.items)
      setIntakeModes(r.modes)
    } catch {
      /* 다음 동기화에서 다시 */
    }
  }, [])
  const loadRule = useCallback(async () => {
    const r = await http.get<{ current: ApiRule | null }>('/api/bonus-rule')
    setBonusRule(toRule(r.current))
  }, [])

  async function loadParent() {
    // 오늘 기준 3주 전 월요일부터 6주(42일)를 먼저 불러온다
    const start = shift(WEEK[0], -21)
    ranges.current = [[start, shift(start, 41)]]
    const [fam, subs] = await Promise.all([
      http.get<{ child: { id: string; name: string; avatar: AvatarKey } | null }>('/api/family'),
      http.get<{ subjects: ApiSubject[] }>('/api/subjects'),
      loadHome(),
      fetchRange(ranges.current[0][0], ranges.current[0][1]),
      loadRewards(),
      loadExchanges(),
      loadLedger(),
      loadNotis(),
      loadRule(),
      loadDrafts(),
    ]).then((r) => [r[0], r[1]] as const)
    if (fam.child) setChild({ id: fam.child.id, name: fam.child.name, avatar: fam.child.avatar })
    const map: Partial<Record<SubjectKey, string>> = {}
    for (const s of subs.subjects) {
      const k = subjectKeyOf(s)
      if (!map[k]) map[k] = s.id
    }
    subjectIds.current = map
    setActiveSubjects(Object.keys(map) as SubjectKey[])
  }

  /** 보호자 화면 진입 시 한 번: 세션 확인 후 분기 */
  const initParent = useCallback(async () => {
    try {
      const me = await http.get<{
        role: string
        guardian: { id: string; displayName: string; isOwner: boolean } | null
        family: { name: string; hasChild: boolean }
      }>('/api/auth/me')
      if (me.role !== 'GUARDIAN' || !me.guardian) return setParentAuth('login')
      setGuardian(me.guardian)
      setFamilyName(me.family.name)
      if (!me.family.hasChild) return setParentAuth('onboarding')
      await loadParent()
      setParentAuth('in')
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) setParentAuth('login')
      else {
        setParentAuth('login')
        fail(e)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /** 로그인/가입/초대 수락 뒤 공통: next 경로에 따라 화면을 정한다 */
  async function enterParent(d: { guardian: { id: string; displayName: string; isOwner: boolean }; family: { name: string }; next: string }) {
    setGuardian(d.guardian)
    setFamilyName(d.family.name)
    if (d.next.startsWith('/onboarding')) return setParentAuth('onboarding')
    await loadParent()
    setParentAuth('in')
  }

  /* ===== 보호자: 인증 ===== */
  type AuthData = { guardian: { id: string; displayName: string; isOwner: boolean }; family: { name: string }; next: string }
  async function authCall(url: string, body: unknown): Promise<ApiResult> {
    try {
      const d = await http.post<AuthData>(url, body)
      if (d.next.startsWith('/login')) return new ApiError(403, 'FORBIDDEN', '소속된 가족이 없어요. 초대 링크로 합류해 주세요.')
      await enterParent(d)
      return null
    } catch (e) {
      return e instanceof ApiError ? e : new ApiError(0, 'NETWORK', errText(e))
    }
  }
  const login = (email: string, password: string) => authCall('/api/auth/login', { email, password })
  const signup = (v: { email: string; password: string; displayName: string; familyName: string }) => authCall('/api/auth/signup', v)
  const acceptInvite = (code: string, v: { mode: 'LOGIN' | 'SIGNUP'; email: string; password: string; displayName?: string }) =>
    authCall(`/api/invites/${encodeURIComponent(code)}/accept`, v)

  async function logout() {
    try {
      await http.post('/api/auth/logout')
    } catch {
      /* 세션이 없어도 로그아웃 처리 */
    }
    setHomework([])
    setExchanges([])
    setLedger([])
    setDrafts([])
    setParentAuth('login')
  }

  /** 온보딩 마지막: 아이 프로필 생성 → 보너스 설정 → (선택) 기기 연결 */
  async function finishOnboarding(v: { name: string; avatar: AvatarKey; pin: string; bonus: BonusRule; deviceLabel: string | null }): Promise<ApiResult> {
    try {
      await http.post('/api/children', { name: v.name, avatar: v.avatar, pin: v.pin })
      await http.put('/api/bonus-rule', ruleBody(v.bonus))
      if (v.deviceLabel) {
        await http.post('/api/devices', { label: v.deviceLabel })
        window.location.assign('/kid')
        return null
      }
      await loadParent()
      setParentAuth('in')
      return null
    } catch (e) {
      return e instanceof ApiError ? e : new ApiError(0, 'NETWORK', errText(e))
    }
  }

  /* ===== 보호자: 숙제 ===== */
  async function parentSetCheck(id: string, done: boolean, noteText: string): Promise<boolean> {
    try {
      await http.put(`/api/homeworks/${id}/check`, { done, ...(noteText ? { messageToChild: noteText.slice(0, 50) } : {}) })
      await Promise.all([refreshHomework(), loadHome(), loadLedger()])
      return true
    } catch (e) {
      fail(e)
      return false
    }
  }
  async function excludeHomework(id: string, reason: string | undefined): Promise<boolean> {
    try {
      if (reason === undefined) await http.del(`/api/homeworks/${id}/exclude`)
      else await http.post(`/api/homeworks/${id}/exclude`, { reason })
      await Promise.all([refreshHomework(), loadHome(), loadLedger()])
      return true
    } catch (e) {
      fail(e)
      return false
    }
  }
  /** 숙제 한 건 등록 */
  async function addHomework(items: Omit<Homework, 'id' | 'done'>[]): Promise<boolean> {
    try {
      for (const i of items) {
        const subjectId = subjectIds.current[i.subject]
        if (!subjectId) throw new ApiError(400, 'VALIDATION_ERROR', '과목을 찾을 수 없어요. 다시 시도해 주세요.')
        await http.post('/api/homeworks', { subjectId, title: i.title, amount: i.amount ?? '', startDate: i.start ?? null, dueDate: i.date, points: i.stars })
      }
      await Promise.all([refreshHomework(), loadHome()])
      return true
    } catch (e) {
      fail(e)
      return false
    }
  }
  /** 숙제 수정 (반복 숙제는 이 날짜 건만 예외로 수정된다) */
  async function editHomework(id: string, v: { subject: SubjectKey; title: string; amount?: string; start?: string; date: string; stars: number }): Promise<boolean> {
    try {
      const subjectId = subjectIds.current[v.subject]
      if (!subjectId) throw new ApiError(400, 'VALIDATION_ERROR', '과목을 찾을 수 없어요. 다시 시도해 주세요.')
      await http.patch(`/api/homeworks/${id}`, { subjectId, title: v.title, amount: v.amount ?? '', startDate: v.start ?? null, dueDate: v.date, points: v.stars })
      await Promise.all([refreshHomework(), loadHome(), loadLedger()])
      return true
    } catch (e) {
      fail(e)
      return false
    }
  }
  async function deleteHomework(id: string): Promise<boolean> {
    try {
      await http.del(`/api/homeworks/${id}`)
    } catch (e) {
      fail(e)
      return false
    }
    setHomework((l) => l.filter((h) => h.id !== id))
    await Promise.all([refreshHomework(), loadHome(), loadLedger()]).catch(() => {}) // 삭제는 끝났다. 화면 갱신 실패는 다음 동기화가 맞춘다
    return true
  }
  /** 못 한 숙제를 다른 날로 옮기기. 이름·과목·별은 서버에 있는 그대로 유지된다 */
  async function moveHomework(id: string, toDate: string): Promise<boolean> {
    try {
      const r = await http.post<{ homework: ApiHw }>(`/api/homeworks/${id}/move`, { toDate })
      setHomework((l) => l.map((h) => (h.id === id ? { ...toHw(r.homework), cheer: h.cheer } : h)))
    } catch (e) {
      fail(e)
      return false
    }
    await Promise.all([refreshHomework(), loadHome()]).catch(() => {})
    return true
  }
  /* ===== 보호자: 숙제 자동 등록 ===== */
  /** 글·사진·말을 보내 숙제를 찾는다. 화면을 옮겨도 계속되도록 여기서 진행 상태를 들고 있다 */
  async function submitIntake(body: { source: 'TEXT' | 'VOICE'; text: string } | { source: 'PHOTO'; mediaType: 'image/jpeg'; data: string }): Promise<boolean> {
    if (intakeBusy) return false
    setIntakeBusy(body.source)
    try {
      const r = await http.post<{ found: number; registered: number }>('/api/homework-drafts', body)
      const ask = r.found - r.registered
      say(
        !r.found ? '숙제를 찾지 못했어요. 다시 해 보거나 직접 등록해 주세요'
          : !r.registered ? `숙제 ${r.found}개를 찾았어요. 확인하고 승인해 주세요`
            : ask ? `${r.registered}개는 바로 등록했고, ${ask}개는 확인이 필요해요` : `숙제 ${r.registered}개를 바로 등록했어요`,
      )
      await Promise.all([loadDrafts(), ...(r.registered ? [refreshHomework(), loadHome()] : [])]).catch(() => {})
      return true
    } catch (e) {
      fail(e)
      return false
    } finally {
      setIntakeBusy(null)
    }
  }
  /** 승인·거절 공통. 다른 보호자가 먼저 처리했으면 목록을 다시 맞춘다 */
  async function decideDrafts(url: string, body: unknown, ids: string[]): Promise<boolean> {
    try {
      await http.post(url, body)
    } catch (e) {
      fail(e)
      if (e instanceof ApiError && (e.code === 'ALREADY_PROCESSED' || e.code === 'NOT_FOUND')) await loadDrafts()
      return false
    }
    setDrafts((l) => l.filter((d) => !ids.includes(d.id)))
    await Promise.all([loadDrafts(), refreshHomework(), loadHome()]).catch(() => {})
    return true
  }
  const approveDrafts = (ids: string[]) => decideDrafts('/api/homework-drafts/approve', { ids }, ids)
  const rejectDraft = (id: string) => decideDrafts('/api/homework-drafts/reject', { id }, [id])
  async function approveEdited(id: string, v: { subject?: SubjectKey; title: string; amount: string; startDate: string | null; dueDate: string; points: number }): Promise<boolean> {
    const { subject, ...rest } = v
    return decideDrafts('/api/homework-drafts/approve', { id, edit: { ...rest, ...(subject ? { subjectId: subjectIds.current[subject] } : {}) } }, [id])
  }
  /** 자동 등록으로 들어간 숙제를 한 번에 삭제 */
  async function removeIntakeHomeworks(homeworkIds: string[]): Promise<boolean> {
    try {
      await http.post('/api/homework-drafts/remove', { homeworkIds })
    } catch (e) {
      fail(e)
      return false
    }
    setHomework((l) => l.filter((h) => !homeworkIds.includes(h.id)))
    await Promise.all([refreshHomework(), loadHome(), loadLedger()]).catch(() => {})
    return true
  }
  async function setIntakeMode(source: IntakeSource, mode: IntakeMode): Promise<boolean> {
    try {
      setIntakeModes((await http.put<{ modes: Record<IntakeSource, IntakeMode> }>('/api/homework-drafts/settings', { source, mode })).modes)
      return true
    } catch (e) {
      fail(e)
      return false
    }
  }
  /** 과목 목록(숨김 포함) 조회 / 숨김 전환 */
  async function loadSubjects() {
    const r = await http.get<{ subjects: ApiSubject[] }>('/api/subjects?includeHidden=true')
    return r.subjects as (ApiSubject & { hidden?: boolean })[]
  }
  async function setSubjectHidden(id: string, hidden: boolean): Promise<boolean> {
    try {
      await http.patch(`/api/subjects/${id}`, { hidden })
      const subs = await http.get<{ subjects: ApiSubject[] }>('/api/subjects')
      const map: Partial<Record<SubjectKey, string>> = {}
      for (const s of subs.subjects) {
        const k = subjectKeyOf(s)
        if (!map[k]) map[k] = s.id
      }
      subjectIds.current = map
      setActiveSubjects(Object.keys(map) as SubjectKey[])
      return true
    } catch (e) {
      fail(e)
      return false
    }
  }
  /** 반복 숙제 등록 (요일 1=월 ~ 7=일) */
  async function addSeries(v: { subject: SubjectKey; title: string; amount?: string; stars: number; weekdays: number[]; startDate: string; endDate: string }): Promise<number | null> {
    try {
      const subjectId = subjectIds.current[v.subject]
      if (!subjectId) throw new ApiError(400, 'VALIDATION_ERROR', '과목을 찾을 수 없어요. 다시 시도해 주세요.')
      const r = await http.post<{ createdCount: number }>('/api/homework-series', {
        subjectId, title: v.title, amount: v.amount ?? '', points: v.stars, weekdays: v.weekdays, startDate: v.startDate, endDate: v.endDate,
      })
      await Promise.all([refreshHomework(), loadHome()])
      return r.createdCount
    } catch (e) {
      fail(e)
      return null
    }
  }
  /** 주 계획 복사. 원본 숙제 ID 목록을 대상 주로 옮긴다 */
  async function copyWeek(sourceWeekStart: string, targetWeekStart: string, homeworkIds: string[]): Promise<number | null> {
    try {
      const r = await http.post<{ createdCount: number }>('/api/homeworks/copy-week', { sourceWeekStart, targetWeekStart, dryRun: false, homeworkIds })
      await Promise.all([refreshHomework(), loadHome()])
      return r.createdCount
    } catch (e) {
      fail(e)
      return null
    }
  }
  async function addCheer(target: { homeworkId?: string; date: string }, text: string): Promise<boolean> {
    try {
      await http.post('/api/cheers', target.homeworkId ? { targetType: 'HOMEWORK', homeworkId: target.homeworkId, message: text } : { targetType: 'DAY', date: target.date, message: text })
      await refreshHomework()
      return true
    } catch (e) {
      fail(e)
      return false
    }
  }

  /* ===== 보호자: 교환·상품 ===== */
  const afterExchange = () => Promise.all([loadExchanges(), loadHome(), loadLedger(), loadNotis()])
  async function approveExchange(id: string, deliverNow: boolean): Promise<'ok' | 'NOT_ENOUGH' | 'ERROR'> {
    try {
      await http.post(`/api/exchanges/${id}/approve`, { deliverNow })
      await afterExchange()
      return 'ok'
    } catch (e) {
      if (e instanceof ApiError && e.code === 'NOT_ENOUGH_POINTS') return 'NOT_ENOUGH'
      fail(e)
      if (e instanceof ApiError && (e.code === 'ALREADY_PROCESSED' || e.code === 'INVALID_STATE')) await afterExchange().catch(() => {})
      return 'ERROR'
    }
  }
  async function rejectExchange(id: string, note: string) {
    try {
      await http.post(`/api/exchanges/${id}/reject`, note ? { messageToChild: note.slice(0, 50) } : {})
      await afterExchange()
    } catch (e) {
      fail(e)
    }
  }
  async function deliverExchange(id: string) {
    try {
      await http.post(`/api/exchanges/${id}/deliver`)
      await afterExchange()
    } catch (e) {
      fail(e)
    }
  }
  /** 반복 숙제의 '이 날짜 이후 모두' 수정 / 삭제 */
  async function editSeriesFollowing(seriesId: string, fromDate: string, v: { subject: SubjectKey; title: string; amount?: string; stars: number }): Promise<boolean> {
    try {
      const subjectId = subjectIds.current[v.subject]
      if (!subjectId) throw new ApiError(400, 'VALIDATION_ERROR', '과목을 찾을 수 없어요. 다시 시도해 주세요.')
      await http.patch(`/api/homework-series/${seriesId}`, { scope: 'FOLLOWING', fromDate, subjectId, title: v.title, amount: v.amount ?? '', points: v.stars })
      await Promise.all([refreshHomework(), loadHome(), loadLedger()])
      return true
    } catch (e) {
      fail(e)
      return false
    }
  }
  async function deleteSeriesFollowing(seriesId: string, fromDate: string): Promise<boolean> {
    try {
      await http.del(`/api/homework-series/${seriesId}?scope=FOLLOWING&fromDate=${fromDate}`)
      await Promise.all([refreshHomework(), loadHome(), loadLedger()])
      return true
    } catch (e) {
      fail(e)
      return false
    }
  }
  /** 칭찬 수정 / 삭제 (작성자만) */
  async function editCheer(id: string, message: string): Promise<boolean> {
    try {
      await http.patch(`/api/cheers/${id}`, { message })
      await refreshHomework()
      return true
    } catch (e) {
      fail(e)
      return false
    }
  }
  async function deleteCheer(id: string): Promise<boolean> {
    try {
      await http.del(`/api/cheers/${id}`)
      await refreshHomework()
      return true
    } catch (e) {
      fail(e)
      return false
    }
  }
  /** 승인된 교환 취소 (별 복구) */
  async function cancelApprovedExchange(id: string, reason?: string): Promise<boolean> {
    try {
      await http.post(`/api/exchanges/${id}/cancel`, reason ? { reason } : {})
      await afterExchange()
      return true
    } catch (e) {
      fail(e)
      return false
    }
  }
  async function saveReward(r: Omit<Reward, 'id'> & { id?: string }): Promise<boolean> {
    try {
      const body = { name: r.name, cost: r.stars, emoji: r.icon, description: r.desc ?? '', ...(r.id ? { soldOut: !!r.soldOut } : {}) }
      if (r.id) await http.patch(`/api/rewards/${r.id}`, body)
      else await http.post('/api/rewards', body)
      await loadRewards()
      return true
    } catch (e) {
      fail(e)
      return false
    }
  }
  async function deleteReward(id: string): Promise<boolean> {
    try {
      await http.del(`/api/rewards/${id}`)
      await Promise.all([loadRewards(), loadExchanges()])
      return true
    } catch (e) {
      fail(e)
      return false
    }
  }

  /* ===== 보호자: 포인트·보너스·알림 ===== */
  async function adjustPoints(delta: number, reason: string, kidVisible: boolean): Promise<boolean> {
    try {
      await http.post('/api/points/adjust', { direction: delta > 0 ? 'PLUS' : 'MINUS', amount: Math.abs(delta), reason, showToChild: kidVisible })
      await Promise.all([loadHome(), loadLedger()])
      return true
    } catch (e) {
      fail(e)
      return false
    }
  }
  const ruleBody = (r: BonusRule) => ({
    enabled: r.enabled,
    periodType: r.period === 'month' ? 'MONTHLY' : 'WEEKLY',
    criteriaType: r.criterion === 'count' ? 'COUNT' : 'RATE',
    criteriaValue: r.percent,
    bonusPoints: r.points,
  })
  async function setBonus(r: BonusRule) {
    try {
      await http.put('/api/bonus-rule', ruleBody(r))
      await Promise.all([loadRule(), loadHome()])
    } catch (e) {
      fail(e)
    }
  }
  async function markNotisRead() {
    setNotis((l) => l.map((n) => ({ ...n, unread: false })))
    try {
      await http.post('/api/notifications/read', { all: true })
    } catch (e) {
      fail(e)
    }
  }

  /* ===== 아이 ===== */
  const toggleSeq = useRef(0)
  const toggleQueue = useRef<Promise<unknown>>(Promise.resolve())
  const loadKid = useCallback(async () => {
    const seq = toggleSeq.current
    const [t, shop, rec, nt] = await Promise.all([
      http.get<{
        child: { id: string; name: string; avatar: AvatarKey }
        date: string
        today: { id: string; subject: ApiSubject; title: string; amount: string | null; points: number; done: boolean; startDate?: string | null; dueDate?: string; fromYesterday?: boolean; messageFromGuardian: string | null }[]
        upcoming: { id: string; subject: ApiSubject; title: string; amount: string | null; points: number; startDate?: string | null; dueDate: string; done: boolean }[]
        stars: ApiPoints
        bonus: ApiBonus
        week: KidWeekDay[]
        streakDays: number
        todayMood?: { mood: MoodKey; memo: string | null } | null
        recentCheers?: { message: string; authorName: string; homeworkTitle: string | null; createdAt: string }[]
      }>('/api/child/today'),
      http.get<{ rewards: (ApiReward & { starsNeeded: number })[] }>('/api/child/rewards'),
      http.get<{ history: { type: string; text: string; stars: number; createdAt: string }[]; exchanges: ApiEx[] }>('/api/child/records?limit=50'),
      http.get<{ items: ApiNoti[] }>('/api/notifications?limit=30'),
    ])
    // 태블릿을 켜 둔 채 날이 바뀌면 화면의 '오늘'도 새 날짜로 다시 시작한다
    if (t.date !== TODAY && kstToday() === t.date) return window.location.reload()
    // 불러오는 사이 아이가 또 눌렀으면 이 응답은 옛것이다. 마지막 체크가 끝난 뒤 다시 불러온다
    if (seq !== toggleSeq.current) return
    setChild({ id: t.child.id, name: t.child.name, avatar: t.child.avatar })
    setHomework([
      ...t.today.map<Homework>((h) => ({
        id: h.id,
        subject: subjectKeyOf(h.subject),
        title: h.title,
        amount: h.amount || undefined,
        stars: h.points,
        date: t.date,
        until: h.startDate ? h.dueDate : undefined,
        done: h.done,
        fromYesterday: h.fromYesterday,
        note: h.messageFromGuardian ? { from: '엄마 아빠', text: h.messageFromGuardian, kind: h.done ? 'done' : 'redo' } : undefined,
      })),
      ...t.upcoming.map<Homework>((h) => ({
        id: h.id,
        subject: subjectKeyOf(h.subject),
        title: h.title,
        amount: h.amount || undefined,
        stars: h.points,
        date: h.startDate ?? h.dueDate,
        until: h.startDate ? h.dueDate : undefined,
        done: h.done,
      })),
    ])
    setPoints(t.stars)
    setBonusProg(t.bonus)
    setKidWeek(t.week)
    // 칭찬은 오늘 받은 것만 보여 준다
    setRecentCheers((t.recentCheers ?? []).filter((c) => isoDate(c.createdAt) === t.date).map((c) => ({ message: c.message, from: c.authorName, homeworkTitle: c.homeworkTitle, at: c.createdAt })))
    setTodayMood(t.todayMood ?? null)
    setStreak(t.streakDays)
    setRewards(shop.rewards.map(toReward))
    setExchanges(rec.exchanges.map(toEx).filter((x): x is Exchange => !!x))
    setRewardSeen(rec.exchanges.map((e) => ({ id: e.reward.id, name: e.reward.name, stars: e.cost, icon: iconOf(e.reward.emoji), soldOut: true })))
    setKidHistory(rec.history.map((h, i) => ({ id: `${h.createdAt}-${i}`, date: isoDate(h.createdAt), text: h.text, stars: h.stars })))
    setNews(nt.items.map(toNews))
  }, [])

  /** 자동 동기화: 보이는 동안 주기적으로, 그리고 화면으로 돌아올 때마다 다시 불러온다 */
  const syncRef = useRef<() => Promise<void>>(async () => {})
  syncRef.current = async () => {
    if (isBusy()) return
    if (parentAuth === 'in') await loadParent()
    else if (kidAuth === 'in') await loadKid()
  }
  const syncing = parentAuth === 'in' || kidAuth === 'in'
  useEffect(() => {
    if (!syncing) return
    let running = false
    const tick = () => {
      if (document.visibilityState !== 'visible' || running) return
      running = true
      syncRef.current().catch(() => {}).finally(() => { running = false })
    }
    const timer = window.setInterval(tick, 8000)
    document.addEventListener('visibilitychange', tick)
    window.addEventListener('focus', tick)
    window.addEventListener('online', tick)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
      window.removeEventListener('focus', tick)
      window.removeEventListener('online', tick)
    }
  }, [syncing])

  /** 아이 화면 진입 시 한 번: 아이 세션 → 프로필 선택 → 기기 연결 안내 순으로 분기 */
  const initKid = useCallback(async () => {
    try {
      await http.get('/api/auth/me').then(async (me) => {
        if ((me as { role: string }).role !== 'CHILD') throw new ApiError(401, 'UNAUTHORIZED', '')
        await loadKid()
        setKidAuth('in')
      })
    } catch {
      try {
        const p = await http.get<{ children: KidProfile[] }>('/api/devices/current/profiles')
        setProfiles(p.children)
        setKidAuth('login')
      } catch (e) {
        setKidAuth(e instanceof ApiError && e.code === 'DEVICE_NOT_LINKED' ? 'nodevice' : 'login')
        if (!(e instanceof ApiError && e.code === 'DEVICE_NOT_LINKED')) fail(e, true)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function kidLogin(childId: string, pin: string): Promise<ApiResult> {
    try {
      await http.post('/api/auth/child-login', { childId, pin })
      await loadKid()
      setKidAuth('in')
      return null
    } catch (e) {
      return e instanceof ApiError ? e : new ApiError(0, 'NETWORK', errText(e, true), { kidMessage: errText(e, true) })
    }
  }
  async function kidLogout() {
    try {
      await http.post('/api/auth/child-logout')
    } catch {
      /* 이미 끝난 세션 */
    }
    try {
      const p = await http.get<{ children: KidProfile[] }>('/api/devices/current/profiles')
      setProfiles(p.children)
    } catch {
      /* 프로필 목록은 로그인 화면에서 다시 시도 */
    }
    setKidAuth('login')
  }

  /** 오늘의 기분 고르기 (하루 1건, 다시 고르면 바뀜) */
  async function setMood(mood: MoodKey, memo: string): Promise<boolean> {
    try {
      const r = await http.put<{ mood: { mood: MoodKey; memo: string | null; updatedAt: string } }>('/api/child/mood', { mood, memo: memo.trim() || null })
      setTodayMood(r.mood)
      return true
    } catch (e) {
      fail(e, true)
      return false
    }
  }

  /** 아이 체크: 화면에는 바로 반영하고, 서버 결과로 맞춘다 */
  async function kidToggle(id: string): Promise<{ done: boolean; allDone: boolean; praise?: string }> {
    const h = homework.find((x) => x.id === id)
    if (!h) return { done: false, allDone: false }
    const done = !h.done
    const seq = ++toggleSeq.current
    setHomework((l) => l.map((x) => (x.id === id ? { ...x, done, note: done ? undefined : x.note } : x)))
    try {
      // 빠르게 두 번 눌러도 누른 순서대로 저장되게 한 줄로 세운다
      const sent = toggleQueue.current.then(() =>
        http.put<{ done: boolean; allDone: boolean; praise: string | null; stars: ApiPoints; bonus: ApiBonus }>(`/api/child/homeworks/${id}/check`, { done }),
      )
      toggleQueue.current = sent.catch(() => {})
      const r = await sent
      setPoints(r.stars)
      setBonusProg(r.bonus)
      if (seq === toggleSeq.current) void loadKid().catch(() => {})
      return { done: r.done, allDone: r.allDone, praise: r.praise ?? undefined }
    } catch (e) {
      setHomework((l) => l.map((x) => (x.id === id ? { ...x, done: h.done } : x)))
      fail(e, true)
      return { done: h.done, allDone: false }
    }
  }
  async function requestExchange(rewardId: string): Promise<string | null> {
    const r = rewards.find((x) => x.id === rewardId)
    if (!r) return null
    try {
      const d = await http.post<{ message: string }>('/api/child/exchanges', { rewardId, expectedCost: r.stars })
      await loadKid()
      return d.message
    } catch (e) {
      fail(e, true)
      await loadKid().catch(() => {})
      return null
    }
  }
  /** 보호자: 하루 숙제 순서 바꾸기 (dir -1 위로, +1 아래로) */
  async function reorderHomework(id: string, dir: -1 | 1) {
    const date = homework.find((h) => h.id === id)?.date
    const ids = homework.filter((h) => h.date === date && !h.start).map((h) => h.id)
    const i = ids.indexOf(id)
    const j = i + dir
    if (i < 0 || j < 0 || j >= ids.length) return
    const next = [...ids]
    ;[next[i], next[j]] = [next[j], next[i]]
    const prev = homework
    const byId = new Map(homework.map((h) => [h.id, h]))
    let k = 0
    setHomework(homework.map((h) => (h.date === date && !h.start ? byId.get(next[k++])! : h)))
    try {
      await http.put('/api/homeworks/order', { date, homeworkIds: next })
    } catch (e) {
      setHomework(prev)
      fail(e)
    }
  }
  async function cancelExchange(id: string): Promise<boolean> {
    try {
      await http.post(`/api/child/exchanges/${id}/cancel`, {})
      await loadKid()
      return true
    } catch (e) {
      fail(e, true)
      await loadKid().catch(() => {})
      return false
    }
  }
  async function markNewsRead() {
    setNews((l) => l.map((n) => ({ ...n, unread: false })))
    try {
      await http.post('/api/notifications/read', { all: true })
    } catch {
      /* 읽음 표시 실패는 조용히 넘김 */
    }
  }

  const setChildInfo = (v: { name: string; avatar: AvatarKey }) => setChild((c) => ({ ...c, ...v }))

  /** 초대 수락 화면 열기 (코드가 없으면 링크 입력부터) */
  const openInvite = (code: string | null) => {
    setInviteCode(code)
    setParentAuth('invite')
  }

  /** 화면 이동 (보호자 <-> 아이 화면은 서로 다른 주소) */
  const goKid = () => window.location.assign('/kid')
  const goParent = () => window.location.assign('/parent')

  return {
    // 화면 설정·인증
    largeText, setLargeText, parentAuth, setParentAuth, kidAuth, profiles, guardian, familyName, child, setChildInfo, inviteCode, openInvite,
    editSeriesFollowing, deleteSeriesFollowing, editCheer, deleteCheer, cancelApprovedExchange,
    reloadParent: async () => { await loadParent() },
    reloadKid: async () => { await loadKid() },
    reloadPoints: async () => { await Promise.all([loadHome(), loadLedger(), loadNotis()]) },
    initParent, initKid, login, signup, acceptInvite, logout, finishOnboarding, kidLogin, kidLogout, goKid, goParent,
    // 데이터
    homework, dayCheers, recentCheers, rewards,
    allRewards: useMemo(() => [...rewards, ...rewardSeen.filter((s) => !rewards.some((r) => r.id === s.id))], [rewards, rewardSeen]),
    exchanges, balance, reserved, available, debt, ledger, notis, news, bonus, bonusProg, week, streak, recentBonus, kidWeek, kidHistory,
    // 동작
    notice, clearNotice, say, ensureRange,
    todayMood, setMood, moodOpen, setMoodOpen, kidToggle, parentSetCheck, excludeHomework, addHomework, editHomework, deleteHomework, moveHomework, loadSubjects, setSubjectHidden, activeSubjects, addSeries, copyWeek, addCheer,
    requestExchange, cancelExchange, reorderHomework, approveExchange, rejectExchange, deliverExchange, saveReward, deleteReward,
    adjustPoints, setBonus, markNotisRead, markNewsRead,
    drafts, intakeModes, intakeBusy, submitIntake, approveDrafts, approveEdited, rejectDraft, removeIntakeHomeworks, setIntakeMode,
  }
}

function shift(d: string, n: number) {
  const [y, m, dd] = d.split('-').map(Number)
  const dt = new Date(y, m - 1, dd + n)
  const p = (x: number) => String(x).padStart(2, '0')
  return `${dt.getFullYear()}-${p(dt.getMonth() + 1)}-${p(dt.getDate())}`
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

export { TODAY }
