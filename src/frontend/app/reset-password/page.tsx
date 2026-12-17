'use client'
import { Suspense, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { http, errText } from '@/lib/client/api'

// 비밀번호 재설정 메일 링크: /reset-password?token=...
function ResetForm() {
  const token = useSearchParams().get('token') ?? ''
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [err, setErr] = useState('')
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    setErr('')
    if (pw.length < 8) return setErr('비밀번호는 8자 이상이에요.')
    if (pw !== pw2) return setErr('비밀번호가 서로 달라요.')
    setBusy(true)
    try {
      await http.post('/api/auth/password-reset/confirm', { token, newPassword: pw })
      setDone(true)
    } catch (e) {
      setErr(errText(e))
    } finally {
      setBusy(false)
    }
  }
  const input = 'h-12 w-full rounded-[12px] border border-gray-300 px-4 t-body'
  return (
    <main className="mx-auto flex min-h-dvh max-w-[480px] flex-col justify-center gap-5 px-6">
      <h1 className="t-h2 font-bold text-gray-800">새 비밀번호 만들기</h1>
      {!token ? (
        <p className="t-body text-danger-text">링크가 올바르지 않아요. 메일의 링크를 다시 눌러 주세요.</p>
      ) : done ? (
        <>
          <p className="t-body text-gray-800">비밀번호를 바꿨어요. 새 비밀번호로 로그인해 주세요.</p>
          <Link href="/parent" className="flex h-12 items-center justify-center rounded-[12px] bg-sky-700 font-semibold text-white">
            로그인하러 가기
          </Link>
        </>
      ) : (
        <>
          <input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="새 비밀번호 (8자 이상)" className={input} />
          <input type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} placeholder="새 비밀번호 확인" className={input} />
          {err && <p className="t-caption text-danger-text">{err}</p>}
          <button disabled={busy} onClick={submit} className="h-12 rounded-[12px] bg-sky-700 font-semibold text-white disabled:opacity-50">
            비밀번호 바꾸기
          </button>
        </>
      )}
    </main>
  )
}

export default function ResetPasswordPage() {
  return (
    <Suspense>
      <ResetForm />
    </Suspense>
  )
}
