// 배포 직후 DB 연결 확인용 헬스 체크 (시스템정의서 12장 #2). 내부 정보는 노출하지 않음
import { NextResponse } from 'next/server'
import { db } from '@/lib/server/db'

export async function GET() {
  try {
    await db()`select 1`
    return NextResponse.json({ status: 'success', data: { db: 'ok' } })
  } catch {
    return NextResponse.json({ status: 'error', error: { code: 'INTERNAL_ERROR', message: 'DB 연결에 실패했습니다.' } }, { status: 500 })
  }
}
