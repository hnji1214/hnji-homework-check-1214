// 통합 테스트: 실제 서버(BASE_URL)와 Supabase DB 대상. 새 가족을 만들어 전 기능을 검증하고 마지막에 가족 삭제로 정리한다.
// 실행: (src/frontend) npx next start -p 3100  →  node tests/integration/api-smoke.mjs
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import postgres from '../../src/frontend/node_modules/postgres/src/index.js'

const BASE = process.env.BASE_URL ?? 'http://localhost:3100'
const env = Object.fromEntries(readFileSync(fileURLToPath(new URL('../../src/frontend/.env.local', import.meta.url)), 'utf8')
  .split('\n').filter((l) => l.includes('=') && !l.startsWith('#')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]))
const sql = postgres(env.DATABASE_URL, { ssl: 'require', max: 2, prepare: false })

let pass = 0, fail = 0
const fails = []
function check(name, cond, extra) {
  if (cond) pass++
  else { fail++; fails.push(name); console.log('  FAIL', name, extra !== undefined ? JSON.stringify(extra).slice(0, 300) : '') }
}

class Client {
  jar = {}
  async call(method, path, body, headers = {}) {
    const cookie = Object.entries(this.jar).map(([k, v]) => `${k}=${v}`).join('; ')
    const res = await fetch(BASE + path, {
      method,
      headers: { Origin: BASE, 'content-type': 'application/json', ...(cookie ? { cookie } : {}), ...headers },
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    })
    for (const sc of res.headers.getSetCookie()) {
      const [pair, ...attrs] = sc.split('; ')
      const i = pair.indexOf('=')
      const name = pair.slice(0, i), val = pair.slice(i + 1)
      if (attrs.some((a) => a.toLowerCase() === 'max-age=0') || val === '') delete this.jar[name]
      else this.jar[name] = val
    }
    const text = await res.text()
    let json = null
    try { json = text ? JSON.parse(text) : null } catch { /* 204 */ }
    return { status: res.status, body: json, data: json?.data, err: json?.error }
  }
  get = (p) => this.call('GET', p)
  post = (p, b = {}) => this.call('POST', p, b)
  put = (p, b = {}) => this.call('PUT', p, b)
  patch = (p, b = {}) => this.call('PATCH', p, b)
  del = (p, b) => this.call('DELETE', p, b)
}

const section = (t) => console.log(`\n# ${t}`)
const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10)
const addDays = (d, n) => new Date(Date.parse(d) + n * 86400e3).toISOString().slice(0, 10)
const mondayOf = (d) => { const w = new Date(d).getUTCDay() || 7; return addDays(d, 1 - w) }
const stamp = Date.now()
const EMAIL = `smoke.${stamp}@example.com`
const PW = 'Pa!ss#word99'
const createdEmails = [EMAIL]

async function main() {
  const mom = new Client(), tablet = new Client(), anon = new Client()

  section('공통: 헬스, 잘못된 요청')
  let r = await anon.get('/api/health'); check('health 200', r.status === 200 && r.data?.db === 'ok', r)
  r = await anon.call('POST', '/api/auth/login', '{bad json', {}); check('잘못된 JSON → 400 BAD_REQUEST', r.status === 400 && r.err?.code === 'BAD_REQUEST', r)
  r = await anon.call('POST', '/api/auth/login', { email: 'a@b.com', password: 'x' }, { Origin: 'https://evil.example' }); check('Origin 불일치 → 403', r.status === 403 && r.err?.code === 'ORIGIN_MISMATCH', r)
  r = await anon.get('/api/parent/home'); check('세션 없음 → 401', r.status === 401 && r.err?.code === 'UNAUTHORIZED', r)

  section('인증: 가입·로그인')
  r = await mom.post('/api/auth/signup', { email: 'bad', password: 'short', displayName: '', familyName: '' })
  check('가입 검증 오류 → 400 + fields', r.status === 400 && r.err?.code === 'VALIDATION_ERROR' && r.err.fields?.email && r.err.fields?.password, r)
  r = await mom.post('/api/auth/signup', { email: EMAIL, password: PW, displayName: '엄마', familyName: '테스트가족' })
  check('가입 201 (특수문자 ! # 비밀번호)', r.status === 201 && r.data?.guardian?.isOwner === true && r.data?.next === '/onboarding', r)
  check('hw_parent 쿠키 발급', !!mom.jar.hw_parent)
  const familyId = r.data?.family?.id
  r = await anon.post('/api/auth/signup', { email: EMAIL.toUpperCase(), password: PW, displayName: '엄마', familyName: 'x' })
  check('이메일 중복(대소문자 무시) → 409 EMAIL_EXISTS', r.status === 409 && r.err?.code === 'EMAIL_EXISTS', r)
  r = await anon.post('/api/auth/login', { email: EMAIL, password: 'wrong-password' }); check('비밀번호 오류 → 401 INVALID_CREDENTIALS', r.status === 401 && r.err?.code === 'INVALID_CREDENTIALS', r)
  r = await anon.post('/api/auth/login', { email: 'nobody@example.com', password: 'wrong-password' }); check('없는 이메일도 같은 응답', r.status === 401 && r.err?.code === 'INVALID_CREDENTIALS', r)
  const mom2 = new Client()
  r = await mom2.post('/api/auth/login', { email: EMAIL, password: PW }); check('로그인 200 → /onboarding(아이 없음)', r.status === 200 && r.data?.next === '/onboarding', r)
  r = await mom.get('/api/auth/me'); check('me: GUARDIAN, hasChild=false', r.data?.role === 'GUARDIAN' && r.data?.family?.hasChild === false, r)

  section('아이 프로필')
  r = await mom.post('/api/children', { name: '민지', avatar: 'unknown', pin: '12' }); check('아이 생성 검증 오류', r.status === 400 && r.err?.fields?.avatar && r.err?.fields?.pin, r)
  r = await mom.post('/api/children', { name: '민지', avatar: 'bear', pin: '1234' }); check('아이 생성 201 + weakPin', r.status === 201 && r.data?.weakPin === true, r)
  const childId = r.data?.child?.id
  r = await mom.post('/api/children', { name: '둘째', avatar: 'cat', pin: '9876' }); check('두 번째 아이 → 409 CHILD_LIMIT', r.status === 409 && r.err?.code === 'CHILD_LIMIT', r)
  r = await mom.patch(`/api/children/${childId}`, { name: '민지2', avatar: 'rabbit' }); check('아이 수정', r.status === 200 && r.data?.child?.name === '민지2', r)
  r = await mom.put(`/api/children/${childId}/pin`, { pin: '4821' }); check('PIN 재설정', r.status === 200 && r.data?.weakPin === false && r.data?.unlocked === true, r)

  section('과목')
  r = await mom.get('/api/subjects'); check('기본 과목 8개', r.data?.subjects?.length === 8, r.data?.subjects?.length)
  const subjects = r.data.subjects
  const math = subjects.find((s) => s.name === '수학'), korean = subjects.find((s) => s.name === '국어')
  r = await mom.post('/api/subjects', { name: '코딩', icon: 'star', color: 'etc' }); check('과목 추가 201', r.status === 201, r)
  const codingId = r.data?.subject?.id
  r = await mom.post('/api/subjects', { name: '코딩', icon: 'star', color: 'etc' }); check('같은 이름 → 409 CONFLICT', r.status === 409 && r.err?.code === 'CONFLICT', r)
  r = await mom.patch(`/api/subjects/${codingId}`, { hidden: true }); check('과목 숨기기', r.data?.subject?.hidden === true, r)
  r = await mom.get('/api/subjects'); check('숨김 과목 목록 제외', r.data.subjects.length === 8, r.data?.subjects?.length)

  section('숙제 등록·수정·삭제')
  r = await mom.post('/api/homeworks', { subjectId: math.id, title: '', dueDate: 'x' }); check('숙제 검증 오류', r.status === 400 && r.err?.fields?.title && r.err?.fields?.dueDate, r)
  r = await mom.post('/api/homeworks', { subjectId: codingId, title: '숨김', dueDate: today }); check('숨김 과목 등록 불가', r.status === 400, r)
  r = await mom.post('/api/homeworks', { subjectId: math.id, title: '수학 익힘', amount: '1~10번', dueDate: today, points: 2 }); check('숙제 등록 201', r.status === 201 && r.data?.homework?.status === 'TODO', r)
  const hw1 = r.data.homework.id
  r = await mom.post('/api/homeworks', { subjectId: korean.id, title: '국어 받아쓰기', dueDate: today, points: 3 }); const hw2 = r.data?.homework?.id
  r = await mom.post('/api/homeworks', { subjectId: korean.id, title: '어제 숙제', dueDate: addDays(today, -1), points: 1 }); const hwPast = r.data?.homework?.id
  r = await mom.post('/api/homeworks', { subjectId: korean.id, title: '내일 숙제', dueDate: addDays(today, 1), points: 1 }); const hwFuture = r.data?.homework?.id
  r = await mom.patch(`/api/homeworks/${hw1}`, { title: '수학 익힘 1', amount: null }); check('숙제 수정', r.data?.homework?.title === '수학 익힘 1' && r.data.homework.amount === null, r)
  r = await mom.get(`/api/homeworks?from=${today}&to=${addDays(today, 6)}`); check('기간 목록 7일', r.data?.days?.length === 7 && r.data.days[0].total === 2, r.data?.days?.[0])
  r = await mom.get(`/api/homeworks?from=${today}&to=${addDays(today, 60)}`); check('42일 초과 → 400', r.status === 400, r)
  r = await mom.post('/api/homework-series', { subjectId: math.id, title: '매일 수학', weekdays: [1, 2, 3, 4, 5, 6, 7], startDate: addDays(today, 10), endDate: addDays(today, 16), points: 1 })
  check('반복 숙제 7개 생성', r.status === 201 && r.data?.createdCount === 7, r)
  const seriesId = r.data?.series?.id
  r = await mom.patch(`/api/homework-series/${seriesId}`, { scope: 'FOLLOWING', fromDate: addDays(today, 13), title: '매일 수학 2' })
  check('반복 이후 모두 수정', r.status === 200 && r.data?.updatedCount === 4, r)
  r = await mom.del(`/api/homework-series/${seriesId}?scope=FOLLOWING&fromDate=${addDays(today, 15)}`); check('반복 이후 삭제', r.status === 200 && r.data?.deletedCount === 2, r)
  r = await mom.del(`/api/homework-series/${seriesId}?scope=ONE&fromDate=${addDays(today, 10)}`); check('반복 하루 삭제', r.status === 200 && r.data?.deletedCount === 1, r)
  r = await mom.post('/api/homeworks/copy-week', { sourceWeekStart: mondayOf(today), targetWeekStart: addDays(mondayOf(today), 14), dryRun: true }); check('주 복사 미리보기', r.status === 200 && r.data?.preview?.length >= 3, r)
  r = await mom.post('/api/homeworks/copy-week', { sourceWeekStart: mondayOf(today), targetWeekStart: addDays(mondayOf(today), 14), dryRun: false, homeworkIds: [hw1] }); check('주 복사 실행', r.data?.createdCount === 1, r)
  r = await mom.post('/api/homeworks/copy-week', { sourceWeekStart: addDays(today, 1), targetWeekStart: today, dryRun: true }); check('월요일 아님 → 400', r.status === 400, r)

  section('못 한 숙제 옮기기')
  r = await mom.post('/api/homeworks', { subjectId: math.id, title: '옮길  숙제', amount: '3쪽', dueDate: addDays(today, -1), points: 4 }); const mv = r.data.homework
  r = await mom.post(`/api/homeworks/${mv.id}/move`, { toDate: addDays(today, -1) }); check('지난 날짜로 옮기기 → 400', r.status === 400 && !!r.err?.fields?.toDate, r)
  r = await mom.post(`/api/homeworks/${mv.id}/move`, { toDate: today }); check('어제 → 오늘, 1번', r.status === 200 && r.data.homework.dueDate === today && r.data.homework.moveCount === 1 && r.data.homework.movedFrom === addDays(today, -1), r)
  r = await mom.post(`/api/homeworks/${mv.id}/move`, { toDate: addDays(today, 1) })
  check('오늘 → 내일, 2번. 이름(띄어쓰기)·분량·과목·별 유지', r.data?.homework?.moveCount === 2 && ['title', 'amount', 'points'].every((k) => r.data.homework[k] === mv[k]) && r.data.homework.subject.id === math.id, r)
  r = await mom.post(`/api/homeworks/${mv.id}/move`, { toDate: addDays(today, 2) }); check('아직 안 온 숙제 → 409', r.status === 409, r)
  await mom.del(`/api/homeworks/${mv.id}`)
  const rs = (await mom.post('/api/homework-series', { subjectId: math.id, title: '반복', weekdays: [1, 2, 3, 4, 5, 6, 7], startDate: today, endDate: today, points: 1 })).data.series.id
  const rh = (await mom.get(`/api/homeworks?from=${today}&to=${today}`)).data.days[0].homeworks.find((h) => h.seriesId === rs)
  r = await mom.post(`/api/homeworks/${rh.id}/move`, { toDate: addDays(today, 1) }); check('반복 숙제 옮기기 → 409', r.status === 409 && r.err?.code === 'INVALID_STATE', r)
  await mom.del(`/api/homeworks/${rh.id}`)

  section('기간 숙제')
  r = await mom.post('/api/homeworks', { subjectId: math.id, title: '기간', startDate: addDays(today, 3), dueDate: addDays(today, 1), points: 2 }); check('끝나는 날이 앞 → 400', r.status === 400 && !!r.err?.fields?.dueDate, r)
  r = await mom.post('/api/homeworks', { subjectId: math.id, title: '기간', startDate: today, dueDate: addDays(today, 100), points: 2 }); check('3개월 초과 → 400', r.status === 400, r)
  r = await mom.post('/api/homeworks', { subjectId: math.id, title: '같은 날', startDate: today, dueDate: today }); check('시작=끝 → 하루 숙제', r.status === 201 && r.data.homework.startDate === null, r)
  await mom.del(`/api/homeworks/${r.data.homework.id}`)
  r = await mom.post('/api/homeworks', { subjectId: math.id, title: '기간', startDate: today, dueDate: addDays(today, 4), points: 2 }); const pd = r.data.homework; check('기간 숙제 등록', r.status === 201 && pd.startDate === today && pd.dueDate === addDays(today, 4), r)
  r = await mom.get(`/api/homeworks?from=${today}&to=${today}`); check('조회 범위 뒤에 끝나는 기간 숙제 → spanning', r.data.spanning.some((h) => h.id === pd.id), r.data)
  r = await mom.post(`/api/homeworks/${pd.id}/move`, { toDate: addDays(today, 6) }); check('기간이 안 끝난 숙제 옮기기 → 409', r.status === 409, r)
  r = await mom.patch(`/api/homeworks/${pd.id}`, { title: '기간2' }); check('이름만 수정하면 기간 유지', r.data?.homework?.startDate === today, r)
  r = await mom.patch(`/api/homeworks/${pd.id}`, { startDate: null, dueDate: addDays(today, 2) }); check('하루 숙제로 바꾸기', r.data?.homework?.startDate === null && r.data.homework.dueDate === addDays(today, 2), r)
  await mom.del(`/api/homeworks/${pd.id}`)

  section('기기 연결·아이 로그인')
  r = await tablet.post('/api/auth/login', { email: EMAIL, password: PW }); check('태블릿에서 보호자 로그인', r.status === 200)
  r = await tablet.post('/api/devices', { label: '' }); check('기기 이름 검증', r.status === 400, r)
  r = await tablet.post('/api/devices', { label: '거실 태블릿' }); check('기기 연결 201 + hw_device', r.status === 201 && !!tablet.jar.hw_device && !tablet.jar.hw_parent && r.data?.next === '/kid/login', r)
  const deviceId = r.data?.device?.id
  r = await tablet.get('/api/devices/current/profiles'); check('프로필 목록', r.status === 200 && r.data?.children?.[0]?.id === childId, r)
  r = await tablet.post('/api/auth/child-login', { childId, pin: '0000' }); check('PIN 오류 → 401 + kidMessage', r.status === 401 && r.err?.code === 'INVALID_CREDENTIALS' && !!r.err.kidMessage, r)
  r = await tablet.get('/api/child/today'); check('아이 세션 없이 아이 API → 401/DEVICE', r.status === 401, r)
  r = await mom.get('/api/devices'); check('기기 목록', r.data?.devices?.length === 1, r)

  section('아이 PIN 잠금 (5회)')
  const lockClient = new Client(); lockClient.jar.hw_device = tablet.jar.hw_device
  let last
  for (let i = 0; i < 5; i++) last = await lockClient.post('/api/auth/child-login', { childId, pin: '1111' })
  check('5회째 → 423 PIN_LOCKED + lockedUntil', last.status === 423 && last.err?.code === 'PIN_LOCKED' && !!last.data?.lockedUntil, last)
  r = await lockClient.post('/api/auth/child-login', { childId, pin: '4821' }); check('잠금 중에는 올바른 PIN도 423', r.status === 423, r)
  r = await mom.get('/api/notifications'); check('보호자에게 PIN_LOCKED 알림', r.data?.items?.some((n) => n.type === 'PIN_LOCKED'), r.data)
  r = await mom.put(`/api/children/${childId}/pin`, { pin: '4821' }); check('PIN 재설정으로 잠금 해제', r.data?.unlocked === true)
  const kid = tablet
  r = await kid.post('/api/auth/child-login', { childId, pin: '4821' }); check('아이 로그인 200', r.status === 200 && r.data?.next === '/kid' && !!kid.jar.hw_kid, r)
  r = await kid.put('/api/child/mood', { mood: 'nope' }); check('기분 검증 오류 400', r.status === 400, r)
  r = await kid.put('/api/child/mood', { mood: 'happy', memo: '오늘 즐거웠다' }); check('기분 등록', r.status === 200 && r.data?.mood?.mood === 'happy', r)
  r = await kid.put('/api/child/mood', { mood: 'proud' }); check('기분 다시 고르면 덮어씀', r.status === 200 && r.data?.mood?.mood === 'proud' && r.data?.mood?.memo === null, r)
  r = await kid.get('/api/child/today'); check('아이 오늘 화면에 기분 포함', r.data?.todayMood?.mood === 'proud', r)
  r = await mom.get('/api/parent/home'); check('보호자 홈에 아이 기분 표시', r.data?.todayMood?.mood === 'proud', r)

  section('아이: 오늘의 숙제·체크·포인트')
  r = await kid.get('/api/child/today'); check('오늘 숙제 2개 + greeting', r.status === 200 && r.data?.today?.length === 2 && !!r.data.greeting && r.data.stars && !('debt' in r.data.stars), r.data)
  r = await kid.put(`/api/child/homeworks/${hw1}/check`, { done: true }); check('체크 → earned 2, debt 없음', r.status === 200 && r.data?.earned === 2 && r.data?.changed === true && !('debt' in r.data.stars) && r.data.stars.balance === 2, r)
  r = await kid.put(`/api/child/homeworks/${hw1}/check`, { done: true }); check('같은 체크 반복 → changed=false (멱등)', r.data?.changed === false && r.data.stars.balance === 2, r)
  r = await kid.put(`/api/child/homeworks/${hwPast}/check`, { done: true }); check('마감 지난 숙제 → 403 PAST_DUE', r.status === 403 && r.err?.code === 'PAST_DUE' && !!r.err.kidMessage, r)
  r = await kid.put(`/api/child/homeworks/${hwFuture}/check`, { done: true }); check('미리 체크 가능', r.status === 200 && r.data?.changed === true, r)
  r = await kid.put(`/api/child/homeworks/${hwFuture}/check`, { done: false }); check('해제 → 응답에 회수 사실 없음', r.data?.earned === 0 && r.data.stars.balance === 2, r)
  r = await kid.put(`/api/child/homeworks/${hw2}/check`, { done: true }); check('오늘 전부 완료 → allDone', r.data?.allDone === true && r.data.stars.balance === 5, r)
  const dup = await Promise.all([kid.put(`/api/child/homeworks/${hwFuture}/check`, { done: true }), kid.put(`/api/child/homeworks/${hwFuture}/check`, { done: true })])
  check('동시 체크 2건 → changed 정확히 1건', dup.filter((x) => x.data?.changed).length === 1, dup.map((x) => x.data?.changed))
  r = await mom.get(`/api/homeworks?from=${today}&to=${today}`); const dayIds = r.data.days[0].homeworks.map((h) => h.id); const flipped = [...dayIds].reverse()
  r = await mom.put('/api/homeworks/order', { date: today, homeworkIds: flipped }); check('보호자 순서 저장', r.data?.saved === true, r)
  r = await kid.get('/api/child/today'); check('아이 화면이 보호자가 정한 순서 그대로 (완료해도 자리 유지)', r.data.today.map((h) => h.id).join() === flipped.filter((id) => r.data.today.some((h) => h.id === id)).join(), r.data?.today)
  check('미리 해도 돼 = 내일 숙제만', r.data.upcoming.every((h) => h.dueDate === addDays(today, 1)), r.data?.upcoming)
  r = await mom.put('/api/homeworks/order', { date: today, homeworkIds: [hw2] }); check('순서 목록 불일치 → 400', r.status === 400, r)
  r = await kid.put('/api/homeworks/order', { date: today, homeworkIds: dayIds }); check('아이는 순서를 못 바꿈', r.status === 401 || r.status === 403, r)
  r = await kid.post(`/api/child/homeworks/${hw1}/proof`, { memo: '다 했어' }); check('메모 인증', r.status === 201 && r.data?.proof?.memo === '다 했어', r)
  r = await mom.get('/api/points/summary'); check('보호자 요약에는 debt 포함', r.data?.balance === 6 && r.data?.debt === 0, r.data)
  r = await kid.get('/api/points/summary'); check('아이 요약에는 debt 없음', r.status === 200 && !('debt' in r.data), r.data)
  r = await kid.get('/api/parent/home'); check('아이 세션으로 보호자 API → 401', r.status === 401, r)
  r = await mom.get('/api/child/today'); check('보호자 세션으로 아이 API → 401(기기 없음)', r.status === 401, r)

  section('보호자 체크 수정·제외·삭제·포인트 변경')
  r = await mom.put(`/api/homeworks/${hw1}/check`, { done: false, messageToChild: '다시 풀어 보자' }); check('보호자 미완료 → 회수 -2', r.data?.changed === true && r.data.points.balance === 4 && r.data.points.debt === 0, r.data)
  r = await kid.get('/api/notifications'); check('아이 알림 CHECK_CHANGED', r.data?.items?.some((n) => n.type === 'CHECK_CHANGED' && n.text.includes('다시 풀어 보자')), r.data)
  r = await kid.get('/api/child/today'); check('보호자 한마디 노출', r.data?.today?.find((h) => h.id === hw1)?.messageFromGuardian === '다시 풀어 보자', r.data?.today)
  r = await mom.put(`/api/homeworks/${hw1}/check`, { done: true }); check('보호자 완료 → +2', r.data?.changed === true && r.data.points.balance === 6, r.data)
  r = await mom.patch(`/api/homeworks/${hw1}`, { points: 5 }); check('완료 숙제 포인트 변경 → 차액 +3', r.data?.points?.balance === 9, r.data)
  r = await mom.patch(`/api/homeworks/${hw1}`, { dueDate: addDays(today, 3) }); check('완료 숙제 날짜 변경 → 409', r.status === 409 && r.err?.code === 'INVALID_STATE', r)
  r = await mom.post(`/api/homeworks/${hw1}/exclude`, { reason: '아파서' }); check('제외 → 포인트 회수', r.data?.homework?.status === 'EXCLUDED' && r.data.points.balance === 4, r.data)
  r = await mom.put(`/api/homeworks/${hw1}/check`, { done: true }); check('제외 숙제 체크 → 409', r.status === 409, r)
  r = await mom.del(`/api/homeworks/${hw1}/exclude`); check('제외 취소 → TODO', r.data?.homework?.status === 'TODO', r)
  r = await mom.del(`/api/homeworks/${hw1}/exclude`); check('제외 상태 아님 → 409', r.status === 409, r)
  r = await mom.put(`/api/homeworks/${hw2}/check`, { done: false }); check('국어 미완료 → 잔액 1', r.data?.points?.balance === 1, r.data)
  r = await mom.post('/api/points/adjust', { direction: 'MINUS', amount: 4, reason: '규칙 위반' }); check('초과 차감 → 갚을 포인트 3', r.status === 200 && r.data.points.balance === 0 && r.data.points.debt === 3 && r.data.debtCreated === 3, r.data)
  r = await kid.get('/api/points/summary'); check('아이에게는 갚을 포인트 비노출', r.data?.balance === 0 && !('debt' in r.data), r.data)
  r = await mom.post('/api/points/adjust', { direction: 'PLUS', amount: 10, reason: '심부름', showToChild: true }); check('더하기는 갚을 포인트부터 → 잔액 7', r.data?.points?.balance === 7 && r.data.points.debt === 0, r.data)
  r = await mom.post('/api/points/adjust', { direction: 'PLUS', amount: 0, reason: '' }); check('조정 검증 오류', r.status === 400, r)
  r = await mom.get('/api/points/ledger?limit=3'); check('원장 페이지네이션', r.data?.items?.length === 3 && !!r.data.nextCursor, r.data?.nextCursor)
  const page2 = await mom.get(`/api/points/ledger?limit=50&cursor=${encodeURIComponent(r.data.nextCursor)}`); check('원장 다음 페이지', page2.status === 200 && page2.data.items.length > 0, page2)
  r = await mom.del(`/api/homeworks/${hwPast}`); check('숙제 삭제', r.status === 200, r)

  section('상점·교환')
  r = await mom.post('/api/rewards', { name: '', cost: 0 }); check('상품 검증 오류', r.status === 400, r)
  r = await mom.post('/api/rewards', { name: '아이스크림', cost: 5, emoji: 'icecream', description: '하나' }); check('상품 등록 201', r.status === 201 && r.data?.cashLikeWarning === false, r)
  const rw1 = r.data.reward.id
  r = await mom.post('/api/rewards', { name: '용돈 1000원', cost: 100, emoji: 'cash' }); check('현금성 경고', r.data?.cashLikeWarning === true, r.data); const rwCash = r.data.reward.id
  r = await mom.post('/api/rewards', { name: '게임 30분', cost: 50, emoji: 'game' }); const rwBig = r.data.reward.id
  r = await kid.get('/api/child/rewards'); check('아이 상점: 가격순, canRequest', r.data?.rewards?.[0]?.name === '아이스크림' && r.data.rewards[0].canRequest === true && r.data.rewards.at(-1).starsNeeded > 0, r.data?.rewards)
  r = await kid.post('/api/child/exchanges', { rewardId: rwBig, expectedCost: 50 }); check('포인트 부족 → 409 + kidMessage', r.status === 409 && r.err?.code === 'NOT_ENOUGH_POINTS' && r.err.kidMessage.includes('더 모으면'), r)
  r = await kid.post('/api/child/exchanges', { rewardId: rw1, expectedCost: 4 }); check('가격 변경 → 409 PRICE_CHANGED + currentCost', r.status === 409 && r.err?.code === 'PRICE_CHANGED' && r.data?.currentCost === 5, r)
  r = await kid.post('/api/child/exchanges', { rewardId: rw1, expectedCost: 5 }); check('교환 신청 201: reserved 5', r.status === 201 && r.data.stars.reserved === 5 && r.data.stars.available === 2, r.data)
  const ex1 = r.data.exchange.id
  r = await mom.get('/api/notifications'); check('보호자 EXCHANGE_REQUESTED 알림', r.data?.items?.some((n) => n.type === 'EXCHANGE_REQUESTED'), r.data?.items?.map((n) => n.type))
  r = await mom.del(`/api/rewards/${rw1}`); check('대기 신청 있는 상품 삭제 → 409', r.status === 409 && r.err?.code === 'HAS_PENDING_EXCHANGE', r)
  r = await kid.post(`/api/child/exchanges/${ex1}/cancel`); check('아이 신청 취소: reserved 해제', r.status === 200 && r.data.stars.reserved === 0, r.data)
  r = await mom.post(`/api/exchanges/${ex1}/approve`, {}); check('아이가 취소한 신청 승인 → 409 INVALID_STATE', r.status === 409 && r.err?.code === 'INVALID_STATE', r)
  r = await kid.post('/api/child/exchanges', { rewardId: rw1, expectedCost: 5 }); const ex2 = r.data.exchange.id
  const approvals = await Promise.all([mom.post(`/api/exchanges/${ex2}/approve`, {}), mom2.post('/api/auth/login', { email: EMAIL, password: PW }).then(() => mom2.post(`/api/exchanges/${ex2}/approve`, {}))])
  check('동시 승인: 차감은 1회만', approvals.every((x) => x.status === 200 || x.status === 409), approvals.map((x) => x.status))
  r = await mom.get('/api/points/summary'); check('승인 후 잔액 7-5=2, reserved 0', r.data?.balance === 2 && r.data.reserved === 0, r.data)
  const [{ n: exchangeLedgers }] = await sql`select count(*)::int n from point_ledger where exchange_id = ${ex2} and type = 'EXCHANGE'`
  check('EXCHANGE 원장 정확히 1건', exchangeLedgers === 1, exchangeLedgers)
  r = await mom.post(`/api/exchanges/${ex2}/approve`, {}); check('같은 보호자 재승인 → 200 멱등', r.status === 200, r)
  r = await mom.post(`/api/exchanges/${ex2}/deliver`); check('지급 완료', r.data?.exchange?.status === 'DELIVERED', r.data)
  r = await mom.post(`/api/exchanges/${ex2}/deliver`); check('지급 재요청 → 200', r.status === 200, r)
  r = await mom.post(`/api/exchanges/${ex2}/cancel`, { reason: '실수' }); check('교환 취소 → 포인트 복구 7', r.data?.points?.balance === 7 && r.data.exchange.status === 'CANCELED_REFUNDED', r.data)
  r = await mom.post(`/api/exchanges/${ex2}/cancel`); check('이미 취소 → 409', r.status === 409, r)
  r = await kid.post('/api/child/exchanges', { rewardId: rw1, expectedCost: 5 }); const ex3 = r.data.exchange.id
  r = await mom.post(`/api/exchanges/${ex3}/reject`, { messageToChild: '주말에 하자' }); check('거절: reserved 해제', r.data?.exchange?.status === 'REJECTED' && r.data.points.reserved === 0 && r.data.points.balance === 7, r.data)
  r = await mom.post(`/api/exchanges/${ex3}/approve`, {}); check('거절된 신청 승인 → 409 ALREADY_PROCESSED', r.status === 409 && r.err?.code === 'ALREADY_PROCESSED', r)
  r = await kid.post('/api/child/exchanges', { rewardId: rw1, expectedCost: 5 }); const ex4 = r.data.exchange.id
  r = await mom.post(`/api/exchanges/${ex4}/approve`, { deliverNow: true, messageToChild: '맛있게 먹어' }); check('바로 주기: DELIVERED', r.data?.exchange?.status === 'DELIVERED' && r.data.points.balance === 2, r.data)
  r = await mom.get('/api/exchanges?status=DELIVERED,REJECTED'); check('교환 목록 + counts', r.data?.items?.length === 2 && r.data.counts.DELIVERED === 1, r.data?.counts)
  r = await mom.patch(`/api/rewards/${rwBig}`, { soldOut: true }); check('품절 처리', r.data?.reward?.soldOut === true, r)
  r = await kid.post('/api/child/exchanges', { rewardId: rwBig, expectedCost: 50 }); check('품절 신청 → REWARD_UNAVAILABLE', r.err?.code === 'REWARD_UNAVAILABLE', r)
  r = await mom.del(`/api/rewards/${rwCash}`); check('상품 삭제 204', r.status === 204, r)
  r = await mom.post('/api/points/adjust', { direction: 'MINUS', amount: 3, reason: '정리' })
  r = await mom.post('/api/points/adjust', { direction: 'PLUS', amount: 3, reason: '정정', showToChild: false }); // 아이에게 숨김
  r = await kid.get('/api/child/records'); check('아이 기록: 회수 숨김, 비노출 조정 제외', r.status === 200 && !r.data.history.some((h) => h.type === 'ADJUST_MINUS' || h.type === 'HW_REVOKE') && r.data.exchanges.length >= 3 && !('debt' in r.data.stars), r.data?.history)

  section('칭찬·알림')
  r = await mom.post('/api/cheers', { targetType: 'HOMEWORK', homeworkId: hw2, message: '잘했어!' }); check('칭찬 작성', r.status === 201, r); const cheerId = r.data?.cheer?.id
  r = await mom.post('/api/cheers', { targetType: 'DAY', date: today, message: '오늘도 멋졌어' }); check('날짜 칭찬', r.status === 201, r)
  r = await mom.post('/api/cheers', { targetType: 'HOMEWORK', homeworkId: hw2, message: '' }); check('칭찬 검증 오류', r.status === 400, r)
  r = await kid.get('/api/child/today'); check('아이 홈 최근 칭찬', r.data?.recentCheers?.length >= 2, r.data?.recentCheers)
  r = await mom.patch(`/api/cheers/${cheerId}`, { message: '정말 잘했어!' }); check('칭찬 수정', r.data?.cheer?.message === '정말 잘했어!', r)
  r = await kid.get('/api/notifications'); check('칭찬은 알림에 넣지 않음 (오늘 화면 대화 영역에서 보임)', !r.data.items.some((n) => n.type === 'CHEER'), r.data)
  r = await kid.post('/api/notifications/read', { all: true }); check('전체 읽음', r.data?.unread === 0, r)
  r = await mom.post('/api/notifications/read', {}); check('읽음 대상 없음 → 400', r.status === 400, r)
  r = await mom.get('/api/auth/me'); check('me unread 숫자', typeof r.data?.unreadNotifications === 'number', r.data)

  section('보너스 규칙·판정')
  r = await mom.get('/api/bonus-rule'); check('기본 규칙: 꺼짐', r.data?.current?.enabled === false, r.data)
  r = await mom.put('/api/bonus-rule', { enabled: true, periodType: 'WEEKLY', criteriaType: 'RATE', criteriaValue: 30, bonusPoints: 5 }); check('규칙 검증(RATE 50~100)', r.status === 400 && r.err.fields.criteriaValue, r)
  r = await mom.put('/api/bonus-rule', { enabled: true, periodType: 'WEEKLY', criteriaType: 'RATE', criteriaValue: 80, bonusPoints: 5 }); check('처음 켜면 이번 주부터', r.status === 200 && r.data?.appliesFrom === mondayOf(today) && r.data.current.enabled === true, r.data)
  r = await mom.get('/api/bonus/progress'); check('진행률', r.data?.enabled === true && r.data.total >= 2 && r.data.period?.start === mondayOf(today), r.data)
  r = await mom.put('/api/bonus-rule', { enabled: true, periodType: 'WEEKLY', criteriaType: 'COUNT', criteriaValue: 3, bonusPoints: 7 }); check('켜진 상태에서 변경 → 다음 주부터(next)', r.data?.appliesFrom === addDays(mondayOf(today), 7) && r.data.next?.criteriaType === 'COUNT' && r.data.current.criteriaType === 'RATE', r.data)
  r = await mom.put('/api/bonus-rule', { enabled: true, periodType: 'WEEKLY', criteriaType: 'RATE', criteriaValue: 80, bonusPoints: 5 }); check('예약 변경 덮어쓰기', r.data?.next?.criteriaType === 'RATE', r.data)
  // 지난주 판정 시나리오: 지난주 숙제를 먼저 만들고, 그 뒤에 지난주부터 켜진 규칙을 DB에 넣는다
  // (규칙 삽입 직후 첫 요청이 자동 판정을 실행하므로 순서가 중요: 요청 진입 시 판정 = 공통 동작 1)
  const lastMon = addDays(mondayOf(today), -7)
  const lastA = (await mom.post('/api/homeworks', { subjectId: math.id, title: '지난주 A', dueDate: addDays(lastMon, 1), points: 1 })).data.homework.id
  await mom.post('/api/homeworks', { subjectId: math.id, title: '지난주 B', dueDate: addDays(lastMon, 2), points: 1 })
  await mom.put(`/api/homeworks/${lastA}/check`, { done: true })
  const b0 = (await sql`select balance from point_accounts where child_id = ${childId}`)[0].balance // 규칙 삽입 전 잔액(지난주 A 완료 +1 포함)
  await sql`update children set created_at = now() - interval '30 days' where id = ${childId}`
  await sql`delete from bonus_rules where family_id = ${familyId} and effective_from > ${lastMon}`
  await sql`insert into bonus_rules (family_id, enabled, period_type, criteria_type, criteria_value, bonus_points, effective_from) values (${familyId}, true, 'WEEKLY', 'COUNT', 1, 7, ${lastMon})`
  r = await mom.get('/api/bonus/periods'); // 공통 동작 1: 요청 진입 시 자동 판정
  check('지난주 자동 판정: ACHIEVED + 7포인트', r.data?.items?.[0]?.result === 'ACHIEVED' && r.data.items[0].paidPoints === 7 && r.data.items[0].start === lastMon, r.data)
  const periodId = r.data.items[0].id
  check('보너스 지급 반영 (b0 + 7)', (await mom.get('/api/points/summary')).data.balance === b0 + 7)
  r = await mom.get('/api/bonus/periods'); check('재조회해도 중복 판정 없음', (await sql`select count(*)::int n from point_ledger where bonus_period_id = ${periodId} and type = 'BONUS'`)[0].n === 1)
  r = await mom.post(`/api/bonus/periods/${periodId}/rejudge`); check('재판정: 변화 없음', r.status === 200 && r.data.changed === false && r.data.period.paidPoints === 7, r.data)
  await mom.put(`/api/homeworks/${lastA}/check`, { done: false })
  r = await mom.post(`/api/bonus/periods/${periodId}/rejudge`); check('숙제 취소 후 재판정 → 미달성·회수', r.data?.changed === true && r.data.period.result === 'NOT_ACHIEVED' && r.data.period.paidPoints === 0 && r.data.points.balance === b0 - 1, r.data) // 숙제 완료 취소(-1) + 보너스 회수(-7)
  r = await mom.post(`/api/bonus/periods/${periodId}/override`, { action: 'PAY', reason: '노력 인정' }); check('직접 지급', r.data?.changed === true && r.data.period.overridden === true && r.data.points.balance === b0 - 1 + 7, r.data)
  r = await mom.post(`/api/bonus/periods/${periodId}/override`, { action: 'PAY', reason: '또' }); check('이미 지급 상태 → 변화 없음', r.data?.changed === false, r.data)
  r = await mom.post(`/api/bonus/periods/${periodId}/override`, { action: 'REVOKE', reason: '' }); check('사유 없음 → 400', r.status === 400, r)
  r = await mom.post(`/api/bonus/periods/${periodId}/override`, { action: 'REVOKE', reason: '정정' }); check('직접 회수', r.data?.changed === true && r.data.points.balance === b0 - 1, r.data)
  r = await mom.get(`/api/homeworks?from=${lastMon}&to=${addDays(lastMon, 6)}`); check('judgedPeriods 포함', r.data?.judgedPeriods?.length === 1, r.data?.judgedPeriods)

  section('원장 정합성 (설계서 6.4 점검 쿼리)')
  const bad1 = await sql`select a.child_id from point_accounts a left join (select child_id, sum(applied_to_balance) b, sum(applied_to_debt) d from point_ledger group by child_id) l using (child_id) where a.family_id = ${familyId} and (a.balance <> coalesce(l.b,0) or a.debt <> coalesce(l.d,0))`
  check('요약 행 = 원장 합계', bad1.length === 0, bad1)
  const bad2 = await sql`select a.child_id from point_accounts a left join (select child_id, sum(cost) r from exchanges where status = 'REQUESTED' group by child_id) e using (child_id) where a.family_id = ${familyId} and a.reserved <> coalesce(e.r,0)`
  check('reserved = 신청 상태 교환 합계', bad2.length === 0, bad2)

  section('리포트·이력·가족')
  r = await mom.get(`/api/reports?from=${addDays(today, -30)}&to=${addDays(today, 30)}`); check('리포트', r.status === 200 && r.data.summary.total > 0 && r.data.bySubject.length > 0 && r.data.weeklyTrend.length === 8 && r.data.streak, r.data)
  r = await mom.get('/api/reports?from=2020-01-01&to=2026-12-31'); check('366일 초과 → 400', r.status === 400, r)
  r = await kid.get(`/api/child/weekly-review?weekStart=${mondayOf(today)}`); check('주간 돌아보기', r.status === 200 && typeof r.data.headline === 'string' && !('todoCount' in r.data), r.data)
  { const wk = r.data.starsEarned, sm = (await kid.get('/api/points/summary')).data; check('돌아보기의 모은 별 = 쓴 별·차감 뺀 값 (첫 주라 내 별과 같음)', wk === sm.available, { wk, sm }) }
  r = await kid.get(`/api/child/weekly-review?weekStart=${addDays(mondayOf(today), -700)}`); check('가족 생성 이전 주 → 400', r.status === 400, r)
  r = await mom.get('/api/history?limit=5'); check('변경 이력 + 페이지', r.status === 200 && r.data.items.length === 5 && !!r.data.nextCursor, r.data?.items?.length)
  r = await mom.get(`/api/history?type=CHECK&targetId=${hw2}`); check('이력 필터', r.data?.items?.length > 0 && r.data.items.every((i) => i.type === 'CHECK'), r.data)
  r = await mom.get('/api/history?type=NOPE'); check('이력 종류 검증', r.status === 400, r)
  r = await mom.get('/api/family'); check('가족 정보', r.data?.guardians?.length === 1 && r.data.me.isOwner && r.data.child?.id === childId, r.data)
  r = await mom.get('/api/parent/home'); check('보호자 홈 요약', r.status === 200 && r.data.today && r.data.points && r.data.bonus && Array.isArray(r.data.onboardingTips), r.data)

  section('초대·보호자 관리·권한')
  r = await mom.get('/api/invites'); check('초대 목록(빈)', r.data?.invites?.length === 0, r)
  r = await mom.post('/api/invites', { inviteeLabel: '할머니' }); check('초대 생성', r.status === 201 && r.data.invite.url.includes('/invite/'), r)
  const inviteUrl = r.data.invite.url, code = inviteUrl.split('/invite/')[1], inviteId = r.data.invite.id
  r = await anon.get(`/api/invites/${code}`); check('초대 확인(공개)', r.status === 200 && r.data.familyName === '테스트가족' && r.data.inviteeLabel === '할머니', r)
  r = await anon.get('/api/invites/not-a-real-code'); check('형식이 다른 코드 → 410 MALFORMED', r.status === 410 && r.err?.code === 'INVITE_INVALID' && r.data?.reason === 'MALFORMED', r)
  const gran = new Client(); const granEmail = `gran.${stamp}@example.com`; createdEmails.push(granEmail)
  r = await gran.post(`/api/invites/${code}/accept`, { mode: 'SIGNUP', email: granEmail, password: PW, displayName: '할머니' }); check('초대 수락(가입)', r.status === 200 && r.data.guardian.isOwner === false && r.data.next === '/parent', r)
  r = await anon.get(`/api/invites/${code}`); check('사용한 초대 → 410 USED', r.status === 410 && r.data?.reason === 'USED', r)
  r = await mom.get('/api/notifications'); check('합류 알림', r.data?.items?.some((n) => n.type === 'GUARDIAN_JOINED'), r.data?.items?.map((n) => n.type))
  r = await gran.get('/api/invites'); check('비소유자 초대 목록 → 403 OWNER_ONLY', r.status === 403 && r.err?.code === 'OWNER_ONLY', r)
  r = await gran.del(`/api/cheers/${cheerId}`); check('작성자 아닌 칭찬 삭제 → 403', r.status === 403, r)
  r = await gran.get('/api/family'); check('다른 보호자 이메일 마스킹', r.data?.guardians?.find((g) => g.isOwner)?.email.includes('***'), r.data?.guardians)
  r = await gran.get(`/api/homeworks?from=${today}&to=${today}`); check('초대받은 보호자도 같은 가족 숙제 조회', r.data?.days?.[0]?.total >= 2, r.data)
  r = await mom.post('/api/invites', {}); const inv2 = r.data.invite.id
  r = await mom.del(`/api/invites/${inv2}`); check('초대 폐기 204', r.status === 204, r)
  r = await mom.del(`/api/family/members/${(await gran.get('/api/auth/me')).data.guardian.id}`); check('보호자 내보내기 204', r.status === 204, r)
  r = await gran.get('/api/family'); check('내보낸 보호자 세션 즉시 무효 → 401', r.status === 401, r)
  r = await mom.del(`/api/family/members/${(await mom.get('/api/auth/me')).data.guardian.id}`); check('자기 자신 내보내기 → 409', r.status === 409, r)

  section('가족 격리 (다른 가족 리소스는 404)')
  const other = new Client(); const otherEmail = `other.${stamp}@example.com`; createdEmails.push(otherEmail)
  r = await other.post('/api/auth/signup', { email: otherEmail, password: PW, displayName: '이웃', familyName: '이웃집' }); const otherFamily = r.data.family.id
  await other.post('/api/children', { name: '이웃아이', avatar: 'dog', pin: '7391' })
  for (const [m, p, b] of [['PATCH', `/api/homeworks/${hw2}`, { title: 'x' }], ['PUT', `/api/homeworks/${hw2}/check`, { done: true }], ['DELETE', `/api/homeworks/${hw2}`], ['POST', `/api/exchanges/${ex2}/approve`, {}], ['PATCH', `/api/rewards/${rw1}`, { name: 'x' }], ['PATCH', `/api/cheers/${cheerId}`, { message: 'x' }], ['PATCH', `/api/children/${childId}`, { name: 'x' }], ['POST', `/api/bonus/periods/${periodId}/rejudge`, {}], ['DELETE', `/api/devices/${deviceId}`]]) {
    r = await other.call(m, p, b); check(`격리 ${m} ${p.split('/').slice(0, 4).join('/')} → 404`, r.status === 404, { s: r.status, e: r.err })
  }
  r = await other.get(`/api/history?targetId=${hw2}`); check('격리: 다른 가족 이력은 비어 있음', r.data?.items?.length === 0, r.data)
  r = await other.post('/api/homeworks', { subjectId: math.id, title: 'x', dueDate: today }); check('격리: 다른 가족 과목으로 등록 → 404', r.status === 404, r)

  section('크론·기기 해제·로그아웃·가족 삭제')
  r = await anon.get('/api/cron/bonus-judge'); check('크론 비밀 없음 → 401', r.status === 401, r)
  r = await anon.call('GET', '/api/cron/bonus-judge', undefined, { authorization: `Bearer ${env.CRON_SECRET}` }); check('크론 성공', r.status === 200 && typeof r.data?.judged === 'number', r)
  r = await mom.del(`/api/devices/${deviceId}`); check('기기 해제 204', r.status === 204, r)
  r = await kid.get('/api/child/today'); check('해제 즉시 아이 세션 무효 → 401', r.status === 401, r)
  r = await mom.post('/api/auth/logout'); check('로그아웃: 쿠키 삭제', r.status === 200 && !mom.jar.hw_parent, r)
  r = await mom.get('/api/parent/home'); check('로그아웃 후 401', r.status === 401)
  await mom.post('/api/auth/login', { email: EMAIL, password: PW })
  r = await mom.del('/api/family', { confirmName: '틀린이름' }); check('가족 삭제: 이름 불일치 → 400', r.status === 400, r)
  r = await mom.del('/api/family', { confirmName: '테스트가족' }); check('가족 삭제 200', r.status === 200 && r.data.next === '/login', r)
  const [left] = await sql`select (select count(*) from families where id = ${familyId})::int f, (select count(*) from point_ledger where family_id = ${familyId})::int l, (select count(*) from homeworks where family_id = ${familyId})::int h, (select count(*) from change_logs where family_id = ${familyId})::int c`
  check('가족 데이터 전부 삭제(원장·이력 포함)', left.f === 0 && left.l === 0 && left.h === 0 && left.c === 0, left)
  r = await mom.post('/api/auth/login', { email: EMAIL, password: PW }); check('삭제 후 소유자 계정은 남고 가족 없음', r.status === 200 && r.data.next === '/login?reason=no-family', r)
  r = await other.del('/api/family', { confirmName: '이웃집' }); check('이웃 가족 정리', r.status === 200, r)
  void otherFamily
}

try {
  await main()
} catch (e) {
  fail++; fails.push('예외: ' + e.message); console.error(e)
} finally {
  // 소유자 계정은 가족 삭제 후에도 남으므로 테스트 계정을 직접 정리
  await sql`delete from guardians where email = any(${createdEmails}::text[])`
  await sql`delete from rate_limits where bucket_start > now() - interval '1 hour'`
  await sql.end()
}
console.log(`\n결과: ${pass} 통과 / ${fail} 실패`)
if (fail) { console.log('실패 항목:', fails.join(' | ')); process.exit(1) }
