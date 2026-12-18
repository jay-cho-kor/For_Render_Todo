#!/usr/bin/env node
// CLI tool — uses Supabase service role key to bypass RLS.
// Set SUPABASE_URL, SUPABASE_SERVICE_KEY, CLI_USER_ID in backend/.env
import 'dotenv/config'
import { createClient } from '@supabase/supabase-js'

const { SUPABASE_URL, SUPABASE_SERVICE_KEY, CLI_USER_ID } = process.env

if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
  console.error('오류: SUPABASE_URL과 SUPABASE_SERVICE_KEY를 backend/.env에 설정하세요.')
  process.exit(1)
}
if (!CLI_USER_ID) {
  console.error('오류: CLI_USER_ID를 backend/.env에 설정하세요.')
  console.error('  Supabase Dashboard → Authentication → Users에서 UUID를 확인하세요.')
  process.exit(1)
}

const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
})

async function q(promise) {
  const { data, error } = await promise
  if (error) { console.error('DB 오류:', error.message); process.exit(1) }
  return data
}

const [,, command, ...args] = process.argv

async function cmdAdd() {
  const title = args.join(' ').replace(/^"|"$/g, '').trim()
  if (!title) {
    console.error('사용법: todo add "<내용>"')
    process.exit(1)
  }
  const maxRow = await q(
    db.from('todos').select('position').eq('user_id', CLI_USER_ID)
      .order('position', { ascending: false }).limit(1).maybeSingle()
  )
  const position = (maxRow?.position ?? 0) + 1
  const row = await q(
    db.from('todos')
      .insert({ user_id: CLI_USER_ID, title, position })
      .select('id, title')
      .single()
  )
  console.log(`✅ 추가됨 [${row.id}] ${row.title}`)
}

async function cmdList() {
  const rows = await q(
    db.from('todos')
      .select('id, title, due_date')
      .eq('user_id', CLI_USER_ID)
      .eq('is_completed', false)
      .order('position')
      .order('id')
  )
  if (!rows.length) { console.log('할 일이 없습니다.'); return }
  console.log(`미완료 할 일 (${rows.length}개):`)
  for (const t of rows) {
    const date = t.due_date ? ` (${t.due_date})` : ''
    console.log(`  [${t.id}] ${t.title}${date}`)
  }
}

async function cmdDone() {
  const todoId = parseInt(args[0], 10)
  if (!Number.isFinite(todoId)) {
    console.error('사용법: todo done <ID>')
    process.exit(1)
  }
  const existing = await q(
    db.from('todos').select('id, title, is_completed')
      .eq('id', todoId).eq('user_id', CLI_USER_ID).maybeSingle()
  )
  if (!existing) {
    console.error(`오류: ID ${todoId}를 찾을 수 없습니다.`)
    process.exit(1)
  }
  if (existing.is_completed) {
    console.log(`이미 완료된 항목입니다: [${todoId}] ${existing.title}`)
    return
  }
  const now = new Date().toISOString()
  await q(
    db.from('todos')
      .update({ is_completed: true, completed_at: now, updated_at: now })
      .eq('id', todoId).eq('user_id', CLI_USER_ID)
  )
  console.log(`✅ 완료 처리됨: [${todoId}] ${existing.title}`)
}

async function cmdSummary() {
  const todayStart = new Date()
  todayStart.setUTCHours(0, 0, 0, 0)
  const rows = await q(
    db.from('todos')
      .select('id, title, completed_at')
      .eq('user_id', CLI_USER_ID)
      .eq('is_completed', true)
      .gte('completed_at', todayStart.toISOString())
      .order('completed_at')
  )
  if (!rows.length) { console.log('오늘 완료한 작업이 없습니다.'); return }
  console.log(`오늘 완료한 작업 (${rows.length}개):`)
  for (const t of rows) {
    const time = new Date(t.completed_at).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })
    console.log(`  [${t.id}] ${t.title} (${time} 완료)`)
  }
}

async function cmdPastDone() {
  const today = new Date().toISOString().slice(0, 10)
  const rows = await q(
    db.from('todos')
      .select('id, title, due_date')
      .eq('user_id', CLI_USER_ID)
      .eq('is_completed', false)
      .not('due_date', 'is', null)
      .lt('due_date', today)
  )
  if (!rows.length) { console.log('지나간 미완료 일정이 없습니다.'); return }
  const now = new Date().toISOString()
  await q(
    db.from('todos')
      .update({ is_completed: true, completed_at: now, updated_at: now })
      .eq('user_id', CLI_USER_ID)
      .eq('is_completed', false)
      .not('due_date', 'is', null)
      .lt('due_date', today)
  )
  console.log(`✅ ${rows.length}개의 지나간 일정을 완료 처리했습니다:`)
  for (const t of rows) console.log(`  [${t.id}] ${t.title} (기한: ${t.due_date})`)
}

switch (command) {
  case 'add':      await cmdAdd(); break
  case 'list':     await cmdList(); break
  case 'done':     await cmdDone(); break
  case 'summary':  await cmdSummary(); break
  case 'past-done': await cmdPastDone(); break
  default:
    console.error(`알 수 없는 명령입니다: ${command ?? '(없음)'}`)
    console.error('사용 가능한 명령:')
    console.error('  add "<내용>"   — 새 할 일 추가')
    console.error('  list           — 미완료 할 일 목록')
    console.error('  done <ID>      — 완료 처리')
    console.error('  summary        — 오늘 완료한 작업 조회')
    console.error('  past-done      — 기한 지난 미완료 일정 일괄 완료')
    process.exit(1)
}
