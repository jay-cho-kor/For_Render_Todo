#!/usr/bin/env node
// CLI tool — authenticates with email/password, caches tokens in ~/.todo-cli/session.json
// Requires: SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY in backend/.env (already set for the web app)
import 'dotenv/config'
import { createClient } from '@supabase/supabase-js'
import { readFileSync, writeFileSync, unlinkSync, mkdirSync } from 'fs'
import { homedir } from 'os'
import { join } from 'path'

const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY: ANON_KEY } = process.env
if (!SUPABASE_URL || !ANON_KEY) {
  console.error('오류: SUPABASE_URL과 SUPABASE_PUBLISHABLE_KEY를 backend/.env에 설정하세요.')
  process.exit(1)
}

// ── Session cache (~/.todo-cli/session.json, 권한 600) ────
const SESSION_DIR  = join(homedir(), '.todo-cli')
const SESSION_FILE = join(SESSION_DIR, 'session.json')

function readSession() {
  try { return JSON.parse(readFileSync(SESSION_FILE, 'utf8')) }
  catch { return null }
}

function saveSession(session) {
  mkdirSync(SESSION_DIR, { recursive: true })
  writeFileSync(SESSION_FILE, JSON.stringify({
    access_token:  session.access_token,
    refresh_token: session.refresh_token,
    expires_at:    session.expires_at,
    user_id:       session.user.id,
    email:         session.user.email,
  }, null, 2), { mode: 0o600 })
}

function clearSession() {
  try { unlinkSync(SESSION_FILE) } catch {}
}

// ── Supabase helpers ──────────────────────────────────────
const baseAuth = () => createClient(SUPABASE_URL, ANON_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
}).auth

// Returns an authenticated db client, auto-refreshing the token if needed.
async function getClient() {
  let sess = readSession()
  if (!sess) {
    console.error('로그인이 필요합니다. `npm run cli --prefix backend -- login`을 실행하세요.')
    process.exit(1)
  }
  if (sess.expires_at < Date.now() / 1000 + 60) {
    const { data, error } = await baseAuth().refreshSession({ refresh_token: sess.refresh_token })
    if (error || !data.session) {
      clearSession()
      console.error('세션이 만료됐습니다. 다시 로그인하세요.')
      process.exit(1)
    }
    saveSession(data.session)
    sess = { ...data.session, user_id: data.session.user.id }
  }
  const db = createClient(SUPABASE_URL, ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    accessToken: async () => sess.access_token,
  })
  return { db, userId: sess.user_id }
}

async function q(promise) {
  const { data, error } = await promise
  if (error) { console.error('DB 오류:', error.message); process.exit(1) }
  return data
}

// ── Input helpers ─────────────────────────────────────────
function ask(question) {
  return new Promise(resolve => {
    process.stdout.write(question)
    let buf = ''
    process.stdin.setEncoding('utf8').resume()
    process.stdin.on('data', chunk => {
      buf += chunk
      if (buf.includes('\n')) { process.stdin.pause(); resolve(buf.trim()) }
    })
  })
}

function askPassword(question) {
  if (!process.stdin.isTTY) return ask(question)
  return new Promise(resolve => {
    process.stdout.write(question)
    let pw = ''
    process.stdin.setRawMode(true).resume().setEncoding('utf8')
    process.stdin.on('data', ch => {
      if (ch === '\r' || ch === '\n' || ch === '\u0004') {
        process.stdin.setRawMode(false).pause()
        process.stdout.write('\n')
        resolve(pw)
      } else if (ch === '\u0003') {
        process.exit()
      } else if (ch === '\u007f') {
        pw = pw.slice(0, -1)
      } else {
        pw += ch
      }
    })
  })
}

// ── Commands ──────────────────────────────────────────────
async function cmdLogin() {
  const email    = await ask('이메일: ')
  const password = await askPassword('비밀번호: ')
  const { data, error } = await baseAuth().signInWithPassword({ email, password })
  if (error || !data.session) {
    console.error('로그인 실패:', error?.message ?? '알 수 없는 오류')
    console.error('Google OAuth 계정은 Supabase Dashboard → Authentication → Users에서 비밀번호를 설정하세요.')
    process.exit(1)
  }
  saveSession(data.session)
  console.log(`✅ 로그인됨: ${data.session.user.email}`)
  console.log(`   세션 만료: ${new Date(data.session.expires_at * 1000).toLocaleString('ko-KR')} (자동 갱신)`)
}

async function cmdLogout() {
  clearSession()
  console.log('로그아웃되었습니다.')
}

async function cmdAdd(args) {
  const title = args.join(' ').replace(/^"|"$/g, '').trim()
  if (!title) { console.error('사용법: todo add "<내용>"'); process.exit(1) }
  const { db, userId } = await getClient()
  const maxRow = await q(
    db.from('todos').select('position').eq('user_id', userId)
      .order('position', { ascending: false }).limit(1).maybeSingle()
  )
  const position = (maxRow?.position ?? 0) + 1
  const row = await q(
    db.from('todos').insert({ user_id: userId, title, position }).select('id, title').single()
  )
  console.log(`✅ 추가됨 [${row.id}] ${row.title}`)
}

async function cmdList() {
  const { db, userId } = await getClient()
  const rows = await q(
    db.from('todos').select('id, title, due_date').eq('user_id', userId)
      .eq('is_completed', false).order('position').order('id')
  )
  if (!rows.length) { console.log('할 일이 없습니다.'); return }
  console.log(`미완료 할 일 (${rows.length}개):`)
  for (const t of rows) {
    const date = t.due_date ? ` (${t.due_date})` : ''
    console.log(`  [${t.id}] ${t.title}${date}`)
  }
}

async function cmdDone(args) {
  const todoId = parseInt(args[0], 10)
  if (!Number.isFinite(todoId)) { console.error('사용법: todo done <ID>'); process.exit(1) }
  const { db, userId } = await getClient()
  const existing = await q(
    db.from('todos').select('id, title, is_completed').eq('id', todoId).eq('user_id', userId).maybeSingle()
  )
  if (!existing) { console.error(`오류: ID ${todoId}를 찾을 수 없습니다.`); process.exit(1) }
  if (existing.is_completed) { console.log(`이미 완료된 항목: [${todoId}] ${existing.title}`); return }
  const now = new Date().toISOString()
  await q(
    db.from('todos').update({ is_completed: true, completed_at: now, updated_at: now })
      .eq('id', todoId).eq('user_id', userId)
  )
  console.log(`✅ 완료: [${todoId}] ${existing.title}`)
}

async function cmdSummary() {
  const { db, userId } = await getClient()
  const todayStart = new Date()
  todayStart.setUTCHours(0, 0, 0, 0)
  const rows = await q(
    db.from('todos').select('id, title, completed_at').eq('user_id', userId)
      .eq('is_completed', true).gte('completed_at', todayStart.toISOString()).order('completed_at')
  )
  if (!rows.length) { console.log('오늘 완료한 작업이 없습니다.'); return }
  console.log(`오늘 완료한 작업 (${rows.length}개):`)
  for (const t of rows) {
    const time = new Date(t.completed_at).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })
    console.log(`  [${t.id}] ${t.title} (${time} 완료)`)
  }
}

async function cmdPastDone() {
  const { db, userId } = await getClient()
  const today = new Date().toISOString().slice(0, 10)
  const rows = await q(
    db.from('todos').select('id, title, due_date').eq('user_id', userId)
      .eq('is_completed', false).not('due_date', 'is', null).lt('due_date', today)
  )
  if (!rows.length) { console.log('지나간 미완료 일정이 없습니다.'); return }
  const now = new Date().toISOString()
  await q(
    db.from('todos').update({ is_completed: true, completed_at: now, updated_at: now })
      .eq('user_id', userId).eq('is_completed', false).not('due_date', 'is', null).lt('due_date', today)
  )
  console.log(`✅ ${rows.length}개 완료 처리:`)
  for (const t of rows) console.log(`  [${t.id}] ${t.title} (기한: ${t.due_date})`)
}

// ── Main ──────────────────────────────────────────────────
const [,, command, ...args] = process.argv

switch (command) {
  case 'login':     await cmdLogin(); break
  case 'logout':    await cmdLogout(); break
  case 'add':       await cmdAdd(args); break
  case 'list':      await cmdList(); break
  case 'done':      await cmdDone(args); break
  case 'summary':   await cmdSummary(); break
  case 'past-done': await cmdPastDone(); break
  default:
    console.error(`알 수 없는 명령: ${command ?? '(없음)'}`)
    console.error('사용 가능한 명령:')
    console.error('  login          — 로그인 (최초 1회, 토큰 자동 갱신)')
    console.error('  logout         — 로그아웃')
    console.error('  add "<내용>"   — 새 할 일 추가')
    console.error('  list           — 미완료 목록')
    console.error('  done <ID>      — 완료 처리')
    console.error('  summary        — 오늘 완료한 작업')
    console.error('  past-done      — 기한 지난 미완료 일정 일괄 완료')
    process.exit(1)
}
