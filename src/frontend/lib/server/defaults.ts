// 가족 생성 시 만드는 기본 과목 8개 (데이터베이스설계서 "초기 데이터")
export const DEFAULT_SUBJECTS = [
  { name: '국어', icon: 'hangul_blocks', color: 'korean' },
  { name: '수학', icon: 'number_blocks', color: 'math' },
  { name: '영어', icon: 'abc_blocks', color: 'english' },
  { name: '과학', icon: 'magnifier', color: 'science' },
  { name: '사회', icon: 'globe', color: 'social' },
  { name: '독서', icon: 'open_book', color: 'reading' },
  { name: '학원', icon: 'backpack', color: 'academy' },
  { name: '기타', icon: 'star', color: 'etc' },
] as const
