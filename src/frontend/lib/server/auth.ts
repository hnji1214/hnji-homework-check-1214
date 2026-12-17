import { SignJWT, jwtVerify } from 'jose'
import bcrypt from 'bcryptjs'
import { createHash, randomBytes } from 'node:crypto'

export const COOKIE = { parent: 'hw_parent', device: 'hw_device', kid: 'hw_kid' } as const
const DAY = 86400
export const TTL = { parent: 30 * DAY, device: 90 * DAY, kid: 7 * DAY } as const

function secret(): Uint8Array {
  const s = process.env.JWT_SECRET
  if (!s || s.length < 32) throw new Error('JWT_SECRET 환경변수가 없거나 너무 짧습니다(32자 이상).')
  return new TextEncoder().encode(s)
}

export type TokenPayload = Record<string, string | number | boolean | null>

export async function signToken(payload: TokenPayload, ttlSec: number): Promise<string> {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${ttlSec}s`)
    .sign(secret())
}

export async function verifyToken(token: string | undefined): Promise<TokenPayload | null> {
  if (!token) return null
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ['HS256'] })
    return payload as TokenPayload
  } catch {
    return null
  }
}

// 비밀번호·PIN: bcryptjs(순수 JS, 비용 10)
export const hashSecret = (plain: string) => bcrypt.hash(plain, 10)
export const verifySecret = (plain: string, hash: string) => bcrypt.compare(plain, hash)

export const sha256 = (v: string) => createHash('sha256').update(v).digest('hex')
export const randomCode = (bytes = 32) => randomBytes(bytes).toString('base64url')

const WEAK_PINS = new Set(['0000', '1234', '4321', '1004', '0123', '2580'])
export function isWeakPin(pin: string): boolean {
  return WEAK_PINS.has(pin) || /^(\d)\1{3}$/.test(pin)
}
