// 배포 직후 DB 연결 확인용 헬스 체크 (시스템정의서 12장 #2). 내부 정보는 노출하지 않음
import { NextResponse } from 'next/server'
import { db } from '@/lib/server/db'
import { aiReady } from '@/lib/server/extract'

export async function GET() {
  try {
    // 배포한 코드에 필요한 DB 변경(0003 기간 숙제, 0004 자동 등록)이 적용됐는지도 함께 알려 준다
    const [r] = await db()`
      select exists (select 1 from information_schema.columns
        where table_schema = 'public' and table_name = 'homeworks' and column_name = 'start_date')
        and to_regclass('public.homework_drafts') is not null as ready`
    return NextResponse.json({ status: 'success', data: { db: 'ok', schemaReady: r.ready, aiReady: aiReady() } })
  } catch (e) {
    // 원인 진단용 서버 로그 (비밀번호는 남기지 않음, 응답에는 노출하지 않음)
    const err = e as { code?: string; message?: string }
    let target = 'DATABASE_URL 없음'
    try {
      const u = new URL(process.env.DATABASE_URL ?? '')
      target = `host=${u.hostname} port=${u.port} user=${u.username} db=${u.pathname.slice(1)}`
    } catch {
      if (process.env.DATABASE_URL) target = 'DATABASE_URL 형식 오류'
    }
    console.error('[health] DB 연결 실패', { code: err?.code, message: err?.message, target })
    return NextResponse.json({ status: 'error', error: { code: 'INTERNAL_ERROR', message: 'DB 연결에 실패했습니다.' } }, { status: 500 })
  }
}
