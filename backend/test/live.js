// Explicit, isolated smoke test for the configured development project.
// Admin SQL is restricted to provisioning and removing two disposable Auth users.
// All application reads and writes below use Supabase Auth user sessions.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { connectDatabase } from '../src/db/connection.js'
import { authClient, userClient } from '../src/db/supabase.js'

const base = 'http://localhost:' + (process.env.PORT || 3000) + '/api'
const admin = connectDatabase()
const accounts = [randomUUID(), randomUUID()].map(id => ({
  id, email: 'todo-test-' + id + '@example.com', password: randomUUID() + 'Aa1!',
}))

function browser() {
  let cookie = ''
  return async (method, path, body, status = 200, headers = {}) => {
    const res = await fetch(base + path, {
      method, headers: { cookie, 'Content-Type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const set = res.headers.get('set-cookie')
    if (set) cookie = set.split(';')[0]
    const data = await res.json()
    assert.equal(res.status, status, method + ' ' + path + ' HTTP ' + res.status + ' ' + (data.error || ''))
    return data
  }
}

// Ordinary text round trip through the application API under the fixture user's session.
async function checkLiteralText(request) {
  const before = await request('GET', '/todos')
  const category = await request('POST', '/categories', { name: "Editor's Desk" }, 201)
  const label = await request('POST', '/tags', { name: "Today's Pick" }, 201)
  const title = "O'Brien 원고 검토"
  const notes = '진행률 100% · "최종안" 확인'
  const created = await request('POST', '/todos', {
    title, notes, category_id: category.id, tag_ids: [label.id],
  }, 201)
  assert.equal(created.title, title)
  assert.equal(created.notes, notes)
  assert.equal(created.category_name, "Editor's Desk")
  assert.equal(created.tags[0].name, "Today's Pick")
  const path = '/todos/' + created.id
  const edited = { title: "O'Brien 최종 검토", notes: "진행률 100%_완료 · '교정본'" }
  await request('PUT', path, edited)
  const saved = (await request('GET', '/todos')).find(t => t.id === created.id)
  assert.equal(saved.title, edited.title)
  assert.equal(saved.notes, edited.notes)
  for (const keyword of ["O'Brien", "Today's Pick", '100%_완료', "'교정본'"]) {
    const matches = await request('GET', '/todos?' + new URLSearchParams({ search: keyword }))
    assert.deepEqual(matches.map(t => t.id), [created.id])
  }
  await request('DELETE', path)
  assert.deepEqual(await request('GET', '/todos'), before)
  console.log('PASS Supabase literal text round trip, search, and preservation of other todos')
}

try {
  const a = browser(), b = browser()
  await a('GET','/todos', undefined, 401)
  for (const [index, {id,email,password}] of accounts.entries()) {
    await admin.query(`INSERT INTO auth.users
      (id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,
       raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,
       recovery_token,email_change,email_change_token_new,email_change_token_current,reauthentication_token)
      VALUES ($1,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',
      $2,extensions.crypt($3,extensions.gen_salt('bf')),now(),
      '{"provider":"email","providers":["email"]}','{}',now(),now(),'','','','','','')`,
      [id,email,password])
    const request = index ? b : a
    await request('POST','/auth/email',{email,password})
    assert.equal((await request('GET','/auth/me')).id,id)
  }
  console.log('PASS Supabase Auth and session separation')
  await b('POST','/todos',{title:'stale tab'},409,{'X-Todo-Account':accounts[0].id})
  assert.deepEqual(await b('GET','/todos',undefined,200,{'X-Todo-Account':accounts[1].id}),[])
  console.log('PASS stale tab write rejected after account switch')
  const cat = await a('POST','/categories',{name:'study'},201)
  const tag = await a('POST','/tags',{name:'TagTest'},201)
  const first = await a('POST','/todos',{title:'root',notes:'MyNote',tag_ids:[tag.id],category_id:cat.id, user_id:accounts[1].id},201)
  assert.equal(first.user_id,accounts[0].id)
  assert.equal(first.category_name,'study')
  assert.equal(first.tags[0].id,tag.id)
  assert.equal(first.is_dateless,true)
  const path = '/todos/'+first.id
  for (const keyword of ['tagtest','MYNOTE','root']) assert.equal((await a('GET','/todos?search='+keyword)).length,1)
  assert.equal((await a('PUT',path,{due_date:'2026-12-16',start_time:'09:15',duration_minutes:30})).is_dateless,false)
  assert.equal((await a('PATCH',path+'/toggle')).is_completed,true)
  assert.equal((await a('PATCH',path+'/toggle')).is_completed,false)
  await a('PUT',path,{title:' '},400)
  await a('PUT',path,{due_date:'2026-02-30'},400)
  console.log('PASS CRUD, date validation, tag and memo search')
  for (const list of ['/todos','/tags','/categories']) assert.deepEqual(await b('GET',list),[])
  await b('PUT',path,{title:'not mine'},404)
  await b('DELETE',path,undefined,404)
  await b('PATCH',path+'/toggle',undefined,404)
  await b('PATCH','/todos/reorder',{items:[{id:first.id,parent_id:null,position:7}]},400)
  for (const fields of [{parent_id:first.id},{category_id:cat.id},{tag_ids:[tag.id]}]) {
    await b('POST','/todos',{title:'other',...fields},400)
  }
  assert.deepEqual(await b('GET','/todos'),[])
  const { data, error } = await authClient().signInWithPassword({ email:accounts[1].email, password:accounts[1].password })
  assert.ifError(error)
  const dbB = userClient(data.session.access_token)
  const forged = await dbB.from('todos').insert({title:'invalid',position:1,user_id:accounts[0].id})
  assert.equal(forged.error?.code,'42501')
  const own = await b('POST','/todos',{title:'B'},201)
  const transfer = await dbB.from('todos').update({user_id:accounts[0].id}).eq('id',own.id)
  assert.equal(transfer.error?.code,'42501')
  assert.equal((await a('GET','/todos'))[0].title,'root')
  console.log('PASS RLS select, insert, update, delete, RPCs and cross-owner links')
  const child = await a('POST','/todos',{title:'child',parent_id:first.id},201)
  const grand = await a('POST','/todos',{title:'grand',parent_id:child.id},201)
  await a('PUT',path,{parent_id:grand.id},400)
  await a('PATCH','/todos/reorder',{items:[{id:first.id,parent_id:child.id,position:1}]},400)
  await a('PATCH','/todos/reorder',{items:[{id:child.id,parent_id:first.id,position:9}]})
  await a('DELETE','/categories/'+cat.id)
  assert.equal((await a('GET','/todos?date=2026-12-16'))[0].category_id,null)
  await a('DELETE',path)
  assert.deepEqual(await a('GET','/todos'),[])
  console.log('PASS nested items, cycle prevention, reorder and cascade')
  const series = await a('POST','/todos',{title:'January',due_date:'2027-01-31',
    recurrence:{frequency:'monthly',max_occurrences:3}},201)
  let todos = await a('GET','/todos')
  assert.deepEqual(todos.map(t=>t.due_date),['2027-01-31','2027-02-28','2027-03-31'])
  await a('PUT','/todos/'+todos[1].id,{title:'later',due_date:'2027-03-01',recurrence_scope:'future',tag_ids:[tag.id]})
  todos = await a('GET','/todos')
  assert.deepEqual(todos.map(t=>t.due_date),['2027-01-31','2027-03-01','2027-04-01'])
  assert.deepEqual(todos.map(t=>t.tags.length),[0,1,1])
  await a('DELETE','/todos/'+series.id)
  await a('PUT','/todos/'+todos[2].id,{title:'all',recurrence_scope:'all'})
  assert.deepEqual((await a('GET','/todos')).map(t=>t.title),['all','all'])
  await checkLiteralText(a)
  await a('POST','/auth/logout')
  await a('GET','/todos',undefined,401)
  await b('POST','/auth/logout')
  console.log('PASS series scopes, single-occurrence deletion and logout')
} finally {
  for (const {id,email} of accounts) {
    await admin.query("DELETE FROM auth.users WHERE id=$1 AND email=$2", [id,email])
  }
  await admin.end()
  console.log('Removed temporary Auth users and their fixtures')
}
