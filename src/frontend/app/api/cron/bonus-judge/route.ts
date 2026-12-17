// API-053 보조 일괄 판정 + DB 유지 조회 (Vercel Cron, 시스템정의서 6.3·T-4). 내부 운영용
import { NextResponse, type NextRequest } from 'next/server'
import { timingSafeEqual } from 'node:crypto'
import { db } from '@/lib/server/db'
import { judgePending } from '@/lib/server/bonus'

function authorized(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET
  const got = req.headers.get('authorization') ?? ''
  if (!secret) return false
  const a = Buffer.from(got), b = Buffer.from(`Bearer ${secret}`)
  return a.length === b.length && timingSafeEqual(a, b)
}

export async function GET(req: NextRequest) {
  if (!authorized(req)) {
    return NextResponse.json({ status: 'error', error: { code: 'UNAUTHORIZED', message: '인증이 필요합니다.' } }, { status: 401 })
  }
  try {
    const q = db()
    await q`select 1` // Supabase 비활성 일시정지 방지 (NFR-021)
    const families = await q`select distinct family_id from bonus_rules where enabled`
    let judged = 0
    for (const f of families) judged += await judgePending(f.familyId)
    // 데이터 보존·정리 (데이터베이스설계서 "데이터 보존·정리")
    await q`delete from notifications where created_at < now() - interval '90 days'`
    await q`delete from rate_limits where bucket_start < now() - interval '1 day'`
    await q`delete from password_reset_tokens where coalesce(used_at, expires_at) < now() - interval '7 days'`
    await q`delete from invites where coalesce(used_at, revoked_at, expires_at) < now() - interval '30 days'`
    await q`delete from child_devices where coalesce(revoked_at, expires_at) < now() - interval '30 days'`
    return NextResponse.json({ status: 'success', data: { families: families.length, judged } })
  } catch (e) {
    console.error('[cron] failed', e instanceof Error ? e.message : e)
    return NextResponse.json({ status: 'error', error: { code: 'INTERNAL_ERROR', message: '서버 내부 오류가 발생했습니다.' } }, { status: 500 })
  }
}
