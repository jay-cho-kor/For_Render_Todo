import { readFile } from 'node:fs/promises'
import { connectDatabase, transaction } from './connection.js'

const pool = connectDatabase()
try {
  const sql = await readFile(new URL('./schema.sql', import.meta.url), 'utf8')
  await transaction(pool, client => client.query(sql))
  console.log('Supabase Auth + RLS schema ready')
} finally {
  await pool.end()
}
