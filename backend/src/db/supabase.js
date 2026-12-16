import 'dotenv/config'
import { createClient } from '@supabase/supabase-js'
import { check } from '../middleware/errors.js'

const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY: key } = process.env
if (!SUPABASE_URL || !key?.startsWith('sb_publishable_')) {
  throw new Error('Supabase URL과 publishable 키를 backend/.env에 설정하세요.')
}
const auth = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }

// Never share a signed-in SDK instance between Express requests.
export function authClient() {
  return createClient(SUPABASE_URL, key, { auth }).auth
}

// Store the PKCE verifier only in this browser's server-side session.
export function oauthClient(values) {
  const storage = {
    getItem: name => values[name] ?? null,
    setItem: (name, value) => { values[name] = value },
    removeItem: name => { delete values[name] },
  }
  return createClient(SUPABASE_URL, key, {
    auth: { ...auth, flowType: 'pkce', persistSession: true, storage },
  }).auth
}

export function userClient(token) {
  check(token, '로그인이 필요합니다.', 401)
  return createClient(SUPABASE_URL, key, { auth, accessToken: async () => token })
}

export async function result(query) {
  const { data, error, status } = await query
  if (!error) return data
  if (status === 401) check(false, '다시 로그인해 주세요.', 401)
  if (status === 403) check(false, '접근 권한이 없습니다.', 403)
  if (/^(22|23)/.test(error.code)) check(false, '날짜, 상위 항목 또는 분류가 올바르지 않습니다.')
  throw error
}

export async function listAll(buildQuery) {
  const rows = []
  const size = 500
  for (;;) {
    const page = await result(buildQuery().range(rows.length, rows.length + size - 1))
    rows.push(...page)
    if (page.length < size) return rows
  }
}
