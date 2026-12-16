import 'dotenv/config'
import pg from 'pg'
import { readFileSync } from 'node:fs'

// Calendar dates must stay YYYY-MM-DD across server and browser time zones.
pg.types.setTypeParser(1082, value => value)

export function connectDatabase() {
  const { DATABASE_URL, DATABASE_CA_FILE } = process.env
  if (!DATABASE_URL) throw new Error('backend/.env에 DATABASE_URL을 설정하세요.')
  const url = new URL(DATABASE_URL)
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.password) {
    throw new Error('Supabase PostgreSQL 연결 주소를 확인하세요.')
  }
  // pg connection string SSL options would override our verified TLS settings.
  for (const key of [...url.searchParams.keys()]) {
    if (key.startsWith('ssl')) url.searchParams.delete(key)
  }
  const pool = new pg.Pool({
    connectionString: url.href,
    ssl: { rejectUnauthorized: true, ca: DATABASE_CA_FILE ? readFileSync(DATABASE_CA_FILE) : undefined },
    max: 5,
    connectionTimeoutMillis: 12000,
    idleTimeoutMillis: 30000,
  })
  pool.on('error', err => console.error('DB connection:', err.code))
  return pool
}

export async function transaction(pool, work) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const result = await work(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {})
    throw error
  } finally {
    client.release()
  }
}
