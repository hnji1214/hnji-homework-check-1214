// 아이가 고르는 오늘의 기분 20종 (화면 그림은 features/shared/MoodFace.tsx)
export const MOODS = [
  { key: 'calm', name: '평온' }, { key: 'excited', name: '설렘' }, { key: 'thrilled', name: '신남' }, { key: 'proud', name: '뿌듯' }, { key: 'love', name: '사랑' },
  { key: 'grateful', name: '감사' }, { key: 'happy', name: '행복' }, { key: 'touched', name: '감동' }, { key: 'meh', name: '별로' }, { key: 'bored', name: '지루' },
  { key: 'secret', name: '비밀' }, { key: 'surprised', name: '놀람' }, { key: 'worried', name: '걱정' }, { key: 'sorry', name: '미안' }, { key: 'upset', name: '서운' },
  { key: 'tough', name: '힘듦' }, { key: 'sad', name: '슬픔' }, { key: 'gloomy', name: '우울' }, { key: 'angry', name: '화남' }, { key: 'scared', name: '공포' },
] as const
export type MoodKey = (typeof MOODS)[number]['key']
export const MOOD_KEYS = MOODS.map((m) => m.key) as [MoodKey, ...MoodKey[]]
export const moodName = (k: string) => MOODS.find((m) => m.key === k)?.name ?? ''
