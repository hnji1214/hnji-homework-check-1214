/** 받침 유무에 따른 조사 선택 */
export function hasBatchim(s: string): boolean {
  const c = s.trim().slice(-1).charCodeAt(0)
  if (c < 0xac00 || c > 0xd7a3) return false
  return (c - 0xac00) % 28 !== 0
}
export const eulReul = (s: string) => `${s}${hasBatchim(s) ? '을' : '를'}`
export const iGa = (s: string) => `${s}${hasBatchim(s) ? '이' : '가'}`
export const eunNeun = (s: string) => `${s}${hasBatchim(s) ? '은' : '는'}`
export const trunc = (s: string, n: number) => (s.length > n ? s.slice(0, n) : s)
