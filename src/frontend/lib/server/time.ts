// 한국 시간(Asia/Seoul) 기준 날짜 계산 (NFR-016, C-1). 서버 코드에서 new Date() 직접 사용 금지
const TZ = 'Asia/Seoul'
const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' })
const fmtTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: TZ, hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit',
})

export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

export function todayKst(now: Date = new Date()): string {
  return fmt.format(now)
}

/** Date(timestamptz) → 한국 날짜 YYYY-MM-DD */
export function dateKst(ts: Date | string): string {
  return fmt.format(typeof ts === 'string' ? new Date(ts) : ts)
}

function toUtc(d: string): Date {
  const [y, m, day] = d.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, day))
}
function fromUtc(dt: Date): string {
  return dt.toISOString().slice(0, 10)
}

export function isValidDate(d: string): boolean {
  if (!DATE_RE.test(d)) return false
  return fromUtc(toUtc(d)) === d
}
export function addDays(d: string, n: number): string {
  const dt = toUtc(d)
  dt.setUTCDate(dt.getUTCDate() + n)
  return fromUtc(dt)
}
export function diffDays(a: string, b: string): number {
  return Math.round((toUtc(a).getTime() - toUtc(b).getTime()) / 86400000)
}
/** 1(월) ~ 7(일) */
export function isoWeekday(d: string): number {
  const w = toUtc(d).getUTCDay()
  return w === 0 ? 7 : w
}
export function mondayOf(d: string): string {
  return addDays(d, 1 - isoWeekday(d))
}
export function monthStart(d: string): string {
  return `${d.slice(0, 7)}-01`
}
export function monthEnd(d: string): string {
  const [y, m] = d.split('-').map(Number)
  return fromUtc(new Date(Date.UTC(y, m, 0)))
}
export function nextMonthStart(d: string): string {
  return addDays(monthEnd(d), 1)
}

/** timestamptz → ISO 8601 +09:00 */
export function kstIso(ts: Date | string | null | undefined): string | null {
  if (!ts) return null
  const d = typeof ts === 'string' ? new Date(ts) : ts
  return `${fmt.format(d)}T${fmtTime.format(d)}+09:00`
}

export function dateRange(from: string, to: string): string[] {
  const out: string[] = []
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d)
  return out
}
