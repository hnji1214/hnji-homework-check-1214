// 아이 문구 (F-042). 금지 단어("틀렸어", "벌점" 등)를 쓰지 않고 짧은 구어체로 작성
import { eulReul } from '../shared/korean'

export const KID_TEXT = {
  genericError: '앗, 잠깐 문제가 생겼어. 다시 해 볼까?',
  pastDue: '지난 숙제는 엄마 아빠가 바꿀 수 있어',
  homeworkNotFound: '앗, 이 숙제를 찾을 수 없어',
  rewardSoldOut: '지금은 바꿀 수 없어',
  priceChanged: '별 개수가 바뀌었어. 다시 확인해 줘',
  alreadyChecked: '엄마 아빠가 벌써 확인했어',
  exchangeDone: '엄마 아빠에게 말했어! 좋다고 하면 받을 수 있어',
  exchangeCanceled: '알았어, 안 바꿀게. 별은 그대로야',
  needMore: (n: number) => `별 ${n}개 더 모으면 돼!`,
  pinWrong: '앗, 다시 한번 눌러 볼까?',
  pinLocked: '잠깐 쉬었다 5분 뒤에 다시 해 보자. 기억이 안 나면 엄마 아빠에게 물어봐!',
  deviceRelink: '보호자에게 기기 연결을 다시 부탁해 줘',
  photoTooBig: '사진이 너무 커. 다시 찍어 볼까?',
} as const

export function greeting(total: number, remaining: number): string {
  if (total === 0) return '오늘은 숙제가 없어! 푹 쉬어도 좋아'
  if (remaining === 0) return '오늘 숙제 다 했어! 정말 멋져'
  if (remaining === total) return `오늘 숙제 ${total}개! 어떤 것부터 할까?`
  return `${remaining}개 남았어! 조금만 더 힘내자`
}

export function praise(stars: number, remaining: number, allDone: boolean): string {
  if (allDone) return '오늘 숙제 끝! 정말 대단해'
  if (remaining === 1) return `우와, 거의 다 왔어! 별 ${stars}개 받았어`
  return `우와, 하나 끝! 별 ${stars}개 받았어`
}

export const MILESTONES = [3, 7, 14, 30]

export function weeklyHeadline(done: number, stars: number, cheers: number): string {
  if (done === 0) return '이번 주는 쉬어 가는 주였어. 다음 주에 같이 해 보자'
  const tail = cheers > 0 ? `, 칭찬 ${cheers}개 받았어` : ''
  return `이번 주 숙제 ${done}개 해냈어! 별 ${stars}개 모았어${tail}`
}

export const kidNotice = {
  checkDone: (guardian: string, title: string) => `${guardian}가 ${eulReul(title)} 완료로 해 줬어!`,
  checkRedo: (guardian: string, title: string) => `${guardian}가 ${eulReul(title)} 다시 보자고 했어`,
  cheer: (guardian: string) => `${guardian}가 칭찬을 보냈어!`,
  gift: (guardian: string, n: number) => `${guardian}가 별 ${n}개를 줬어!`,
  bonus: (n: number) => `이번 기간 보너스 별 ${n}개를 받았어!`,
  approved: (name: string) => `${eulReul(name)} 곧 받을 수 있어!`,
  delivered: (name: string) => `${eulReul(name)} 받았어!`,
  rejected: (name: string) => `${name}: 다음에 하자고 했어`,
  refunded: (name: string) => `${name}: 별이 돌아왔어`,
} as const

export const SAMPLE_REWARDS = [
  { name: '게임 30분', cost: 30, emoji: 'game', description: '주말에 게임 30분' },
  { name: '아이스크림', cost: 20, emoji: 'icecream', description: '편의점 아이스크림 1개' },
  { name: '영화 보기', cost: 60, emoji: 'movie', description: '가족과 영화 한 편' },
  { name: '원하는 저녁 메뉴', cost: 40, emoji: 'dinner', description: '저녁 메뉴 고르기' },
] as const
