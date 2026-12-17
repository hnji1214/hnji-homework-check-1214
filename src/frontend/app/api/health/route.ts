// 배포 직후 DB 연결 확인용 헬스 체크 (시스템정의서 12장 #2). 내부 정보는 노출하지 않음
import { NextResponse } from 'next/server'
import { db } from '@/lib/server/db'

export async function GET() {
  try {
    await db()`select 1`
    return NextResponse.json({ status: 'success', data: { db: 'ok' } })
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
