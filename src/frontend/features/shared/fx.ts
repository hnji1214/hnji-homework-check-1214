// 아이 화면용 작은 효과음·진동. 소리는 WebAudio로 직접 만들어서 별도 파일이 필요 없다.
let ctx: AudioContext | null = null

const KEY = 'hw_sound'
export const soundOn = () => {
  try {
    return localStorage.getItem(KEY) !== '0'
  } catch {
    return true
  }
}
export const setSoundOn = (on: boolean) => {
  try {
    localStorage.setItem(KEY, on ? '1' : '0')
  } catch {
    /* 저장 실패는 무시 */
  }
}

function note(freq: number, start: number, dur: number, vol = 0.12, type: OscillatorType = 'sine') {
  if (!ctx) return
  const o = ctx.createOscillator()
  const g = ctx.createGain()
  o.type = type
  o.frequency.value = freq
  const t = ctx.currentTime + start
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(vol, t + 0.02)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(ctx.destination)
  o.start(t)
  o.stop(t + dur + 0.05)
}

export type Sfx = 'pop' | 'undo' | 'cheer' | 'fanfare' | 'coin'
const C5 = 523.25, E5 = 659.25, G5 = 783.99, C6 = 1046.5, E6 = 1318.5

/** 효과음 재생 (소리를 껐거나 지원하지 않으면 조용히 넘어간다) */
export function playSound(kind: Sfx) {
  if (typeof window === 'undefined' || !soundOn()) return
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return
    ctx = ctx ?? new AC()
    if (ctx.state === 'suspended') void ctx.resume()
    if (kind === 'pop') {
      note(C5, 0, 0.12, 0.14)
      note(G5, 0.07, 0.16, 0.14)
    } else if (kind === 'undo') {
      note(G5, 0, 0.1, 0.08)
      note(C5, 0.07, 0.14, 0.08)
    } else if (kind === 'cheer') {
      note(E5, 0, 0.12)
      note(G5, 0.08, 0.12)
      note(C6, 0.16, 0.22)
    } else if (kind === 'coin') {
      note(E6, 0, 0.08, 0.1, 'square')
      note(E6 * 1.5, 0.08, 0.2, 0.08, 'square')
    } else {
      ;[C5, E5, G5, C6, E6].forEach((f, i) => note(f, i * 0.1, 0.3, 0.13))
      note(C6, 0.55, 0.6, 0.12)
    }
  } catch {
    /* 소리 실패는 무시 */
  }
}

/** 진동 (지원하는 기기만) */
export function haptic(pattern: number | number[] = 12) {
  try {
    if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(pattern)
  } catch {
    /* 무시 */
  }
}
