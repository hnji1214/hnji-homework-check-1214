import postgres from 'postgres'

/** 일반 연결과 트랜잭션 모두 같은 태그드 템플릿 API를 쓰므로 하나의 타입으로 다룬다 */
export type Q = postgres.TransactionSql
export type Row = postgres.Row

const toCamel = (s: string) => s.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase())

type G = typeof globalThis & { __hwSql?: postgres.Sql }

/** 서버 전용 DB 클라이언트 (트랜잭션 풀러 호환: prepare false). DB 컬럼은 camelCase로 변환, DATE는 문자열 유지 */
function client(): postgres.Sql {
  const g = globalThis as G
  if (g.__hwSql) return g.__hwSql
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL 환경변수가 없습니다.')
  g.__hwSql = postgres(url, {
    max: 5,
    prepare: false,
    // Supabase 트랜잭션 풀러(6543)는 한 연결에 질의를 연달아 보내면(pipelining) 응답이 멈추거나 섞일 수 있어, 한 번에 하나씩만 보낸다
    max_pipeline: 1,
    ssl: 'require',
    idle_timeout: 20,
    connect_timeout: 10,
    transform: { column: { from: toCamel } },
    types: {
      date: { to: 1082, from: [1082], serialize: (x: unknown) => String(x), parse: (x: string) => x },
      numeric: { to: 1700, from: [1700], serialize: (x: unknown) => String(x), parse: (x: string) => Number(x) },
    },
  })
  return g.__hwSql
}

export function db(): Q {
  return client() as unknown as Q
}

/** 트랜잭션 실행. 오류 시 전체 롤백 (8.2-7) */
export function transaction<T>(fn: (tx: Q) => Promise<T>): Promise<T> {
  return client().begin((tx) => fn(tx as unknown as Q)) as Promise<T>
}

/** PostgreSQL 고유 제약 위반(23505) 여부 */
export function isUniqueViolation(e: unknown, constraint?: string): boolean {
  const err = e as { code?: string; constraint_name?: string }
  return err?.code === '23505' && (!constraint || err.constraint_name === constraint)
}
