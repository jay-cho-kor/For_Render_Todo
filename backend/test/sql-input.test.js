import assert from 'node:assert/strict'
import { once } from 'node:events'
import { test } from 'node:test'
import express from 'express'
import { errorHandler } from '../src/middleware/errors.js'

// Exercise the actual Express routes and SDK serialization without a Supabase connection.
// This file runs in its own node:test process.
process.env.SUPABASE_URL = 'https://todo.invalid'
process.env.SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_test_only'
const { default: todos } = await import('../src/routes/todos.js')
const { default: labels } = await import('../src/routes/labels.js')

async function fixture(t) {
  const localFetch = globalThis.fetch
  const calls = []
  const row = { id: 7, title: "O'Brien 회의", notes: '진행률 100%', todo_tags: [] }
  const other = { id: 8, title: '기타', notes: '진행률 100점', todo_tags: [] }
  t.mock.method(globalThis, 'fetch', async (input, options) => {
    const request = new Request(input, options)
    const url = new URL(request.url)
    const body = request.body ? await request.json() : null
    calls.push({ method: request.method, url, body })
    if (url.pathname.startsWith('/rest/v1/rpc/')) return Response.json(row.id)
    if (body) return Response.json({ id: row.id, ...body })
    return Response.json(url.searchParams.has('id') ? [row] : [row, other])
  })

  const app = express()
  app.use(express.json())
  app.use((req, res, next) => {
    req.session = { auth: { access: 'test-only', expires: Date.now() / 1000 + 3600 } }
    next()
  })
  app.use('/todos', todos)
  app.use('/tags', labels('tags'))
  app.use('/categories', labels('categories'))
  app.use(errorHandler)
  const server = app.listen(0, '127.0.0.1')
  t.after(() => new Promise(resolve => server.close(resolve)))
  await once(server, 'listening')
  const base = 'http://127.0.0.1:' + server.address().port
  const send = (method, path, body) => localFetch(base + path, {
    method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  })
  return { calls, send }
}

test('Todo text stays in JSON arguments to the fixed create and edit RPCs', async t => {
  const { calls, send } = await fixture(t)
  const item = { title: "O'Brien 회의", notes: '자료 "A" 검토 · 100%_완료' }
  assert.equal((await send('POST', '/todos', item)).status, 201)
  const changes = { title: "O'Brien 후속 회의", notes: "팀의 '최종안' 확인" }
  assert.equal((await send('PUT', '/todos/7', changes)).status, 200)
  const writes = calls.filter(c => c.method === 'POST')
  assert.deepEqual(writes.map(c => c.url.pathname + c.url.search),
    ['/rest/v1/rpc/todo_create', '/rest/v1/rpc/todo_edit'])
  assert.deepEqual(writes[0].body, { item, dates: [null], rule: null, tag_ids: [] })
  assert.deepEqual(writes[1].body, { target: 7, changes, scope: 'this', tag_ids: null })
})

test('Names of tags and categories travel in the JSON body', async t => {
  const { calls, send } = await fixture(t)
  const value = { name: "Editor's Pick" }
  for (const table of ['tags', 'categories']) {
    assert.equal((await send('POST', '/' + table, value)).status, 201)
    const call = calls.at(-1)
    assert.equal(call.url.pathname, '/rest/v1/' + table)
    assert.deepEqual([...call.url.searchParams], [['select', '*']])
    assert.deepEqual(call.body, value)
  }
})

test('Literal search filters rows locally without altering the Supabase query', async t => {
  const { calls, send } = await fixture(t)
  for (const [keyword, ids] of [['', [7, 8]], ["O'Brien", [7]], ['100%', [7]], ['_', []]]) {
    const res = await send('GET', '/todos?' + new URLSearchParams({ search: keyword }))
    assert.equal(res.status, 200)
    assert.deepEqual((await res.json()).map(r => r.id), ids)
  }
  assert.equal(calls.length, 4)
  assert.ok(calls.every(c => c.method === 'GET' && c.url.href === calls[0].url.href && !c.body))
})

test('Invalid identifiers and dates return HTTP 400 before any database call', async t => {
  const { calls, send } = await fixture(t)
  for (const [method, path, body] of [
    ['GET', '/todos?category_id=music'],
    ['GET', '/todos?date=2026-02-30'],
    ['PUT', '/todos/unknown', { title: '회의' }],
    ['POST', '/todos', { title: '회의', tag_ids: ['draft'] }],
    ['PATCH', '/todos/3.5/toggle'],
    ['DELETE', '/tags/unknown'],
  ]) assert.equal((await send(method, path, body)).status, 400, path)
  assert.equal(calls.length, 0)
})
