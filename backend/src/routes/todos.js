import express from 'express'
import requireAuth from '../middleware/requireAuth.js'
import { check, id } from '../middleware/errors.js'
import { listAll, result } from '../db/supabase.js'
import { isDate, occurrenceDates } from '../recurrence.js'

const router = express.Router()
router.use(requireAuth)
const select = '*,categories(name,color),todo_tags(tags(id,name,color))'
function format({ categories, todo_tags, ...todo }) {
  return { ...todo, category_name: categories?.name ?? null, category_color: categories?.color ?? null,
    tags: todo_tags.map(link => link.tags).filter(Boolean).sort((a,b) => a.id - b.id) }
}

async function getTodo(db, todoId) {
  check(todoId, '할 일을 찾을 수 없습니다.', 404)
  const data = await result(db.from('todos').select(select).eq('id', todoId).maybeSingle())
  check(data, '할 일을 찾을 수 없습니다.', 404)
  return format(data)
}

function fieldsFrom(body, creating) {
  const fields = {}
  check(body && typeof body === 'object')
  if (creating || 'title' in body) {
    check(typeof body.title === 'string' && body.title.trim(), '제목을 입력하세요.')
    fields.title = body.title.trim()
  }
  if ('notes' in body) {
    check(body.notes === null || typeof body.notes === 'string')
    fields.notes = body.notes
  }
  for (const key of ['category_id', 'parent_id', 'duration_minutes', 'eisenhower_quadrant']) {
    if (key in body) fields[key] = body[key] === null ? null : id(body[key])
  }
  check(!fields.eisenhower_quadrant || fields.eisenhower_quadrant <= 4)
  if ('is_collapsed' in body) {
    check(typeof body.is_collapsed === 'boolean')
    fields.is_collapsed = body.is_collapsed
  }
  if ('due_date' in body || body.is_dateless === true) {
    const date = body.is_dateless === true ? null : body.due_date
    check(date === null || isDate(date), '날짜를 확인하세요.')
    fields.due_date = date
  }
  if ('start_time' in body) {
    check(body.start_time === null || (typeof body.start_time === 'string' &&
      /^([01]\d|2[0-3]):[0-5]\d$/.test(body.start_time)), '시작 시간을 확인하세요.')
    fields.start_time = body.start_time
  }
  if (fields.due_date === null) fields.start_time = null
  return fields
}

function tags(value) {
  if (value === undefined) return null
  check(Array.isArray(value))
  return [...new Set(value.map(id))]
}

router.get('/', async (req, res) => {
  const { dateless, date, week_start, week_end, month, category_id, search, quadrant } = req.query
  const rows = await listAll(() => {
    let query = req.db.from('todos').select(select)
    if (dateless === 'true') query = query.is('due_date', null)
    else if (date) {
      check(isDate(date))
      query = query.eq('due_date', date)
    } else if (week_start || week_end) {
      check(isDate(week_start) && isDate(week_end) && week_start <= week_end)
      query = query.gte('due_date', week_start).lte('due_date', week_end)
    } else if (month) {
      check(isDate(month + '-01'))
      const end = new Date(month + '-01T00:00:00Z')
      end.setUTCMonth(end.getUTCMonth() + 1, 0)
      query = query.gte('due_date', month + '-01').lte('due_date', end.toISOString().slice(0,10))
    }
    if (category_id) query = query.eq('category_id', id(category_id))
    if (quadrant) query = query.eq('eisenhower_quadrant', id(quadrant))
    return query.order('is_completed').order('position').order('id')
  })
  const keyword = String(search ?? '').trim().toLowerCase()
  res.json(rows.map(format).filter(t => !keyword || [t.title,t.notes,...t.tags.map(g => g.name)]
    .some(value => value?.toLowerCase().includes(keyword))))
})

router.post('/', async (req, res) => {
  const item = fieldsFrom(req.body, true)
  const rule = req.body.recurrence ?? null
  const dates = occurrenceDates(item.due_date ?? null, rule)
  const todoId = await result(req.db.rpc('todo_create', { item, dates, rule, tag_ids: tags(req.body.tag_ids) ?? [] }))
  res.status(201).json(await getTodo(req.db, todoId))
})

router.patch('/reorder', async (req, res) => {
  const items = req.body?.items
  check(Array.isArray(items) && items.length)
  const changes = items.map(item => {
    check(item && Number.isFinite(item.position))
    return { id: id(item.id), position: item.position, parent_id: item.parent_id === null ? null : id(item.parent_id) }
  })
  await result(req.db.rpc('todo_reorder', { items: changes }))
  res.json({ ok: true })
})

router.put('/:id', async (req, res) => {
  const changes = fieldsFrom(req.body, false)
  const scope = req.body.recurrence_scope ?? 'this'
  check(['this', 'future', 'all'].includes(scope))
  const todoId = await result(req.db.rpc('todo_edit', {
    target: id(req.params.id), changes, scope, tag_ids: tags(req.body.tag_ids),
  }))
  res.json(await getTodo(req.db, todoId))
})

router.patch('/:id/toggle', async (req, res) => {
  const data = await result(req.db.rpc('todo_toggle', { target: id(req.params.id) }))
  check(data, '할 일을 찾을 수 없습니다.', 404)
  res.json(data)
})

router.delete('/:id', async (req, res) => {
  const data = await result(req.db.from('todos').delete().eq('id', id(req.params.id)).select('id').maybeSingle())
  check(data, '할 일을 찾을 수 없습니다.', 404)
  res.json({ ok: true })
})

export default router
