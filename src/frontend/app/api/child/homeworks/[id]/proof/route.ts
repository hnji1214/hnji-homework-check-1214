// API-043 메모 인증 (P1). 사진 업로드는 Storage 연동 후 지원 (시스템정의서 O-2)
import { z } from 'zod'
import { api, ok } from '@/lib/server/http'
import { transaction } from '@/lib/server/db'
import { AppError } from '@/lib/shared/errors'
import { getHomework } from '@/lib/server/homework'
import { KID_TEXT } from '@/lib/server/kid-text'
import { todayKst } from '@/lib/server/time'

export const POST = api<{ id: string }>('kid', async (c) => {
  const ct = c.req.headers.get('content-type') ?? ''
  let memo: unknown, hasPhoto = false
  if (ct.includes('multipart/form-data')) {
    const fd = await c.req.formData()
    memo = fd.get('memo') ?? ''
    const photo = fd.get('photo')
    hasPhoto = photo instanceof File && photo.size > 0
    if (hasPhoto && (photo as File).size > 500 * 1024) throw new AppError('PAYLOAD_TOO_LARGE', { kidMessage: KID_TEXT.photoTooBig })
  } else {
    memo = (await c.parse(z.object({ memo: z.string().optional() }))).memo ?? ''
  }
  const parsed = z.string().trim().max(50, '메모는 50자 이하로 입력해 주세요.').safeParse(memo)
  if (!parsed.success) throw new AppError('VALIDATION_ERROR', { fields: { memo: parsed.error.issues[0].message } })
  if (hasPhoto) throw new AppError('VALIDATION_ERROR', { message: '사진 인증은 준비 중입니다.', fields: { photo: '사진 인증은 준비 중입니다.' } })
  const kid = c.kid!
  return transaction(async (tx) => {
    const hw = await getHomework(tx, kid.familyId, c.params.id, true)
    if (hw.childId !== kid.childId) throw new AppError('NOT_FOUND', { kidMessage: KID_TEXT.homeworkNotFound })
    if (hw.dueDate < todayKst()) throw new AppError('PAST_DUE', { kidMessage: KID_TEXT.pastDue })
    await tx`update homeworks set proof_memo = ${parsed.data || null} where id = ${hw.id}`
    return ok({ proof: { memo: parsed.data || null, photoUrl: null } }, 201)
  })
})
