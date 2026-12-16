import express from 'express'
import requireAuth from '../middleware/requireAuth.js'
import { check, id } from '../middleware/errors.js'
import { listAll, result } from '../db/supabase.js'

export default function labelsRouter(table) {
  const category = table === 'categories'
  const router = express.Router()
  router.use(requireAuth)

  router.get('/', async (req, res) => {
    res.json(await listAll(() => req.db.from(table).select().order(category ? 'position' : 'name').order('id')))
  })

  function validate(body, creating) {
    const { name, color, icon } = body || {}
    if (creating || name !== undefined) check(typeof name === 'string' && name.trim(), '이름을 입력하세요.')
    if (color !== undefined) check(typeof color === 'string' && /^#[a-f0-9]{6}$/i.test(color), '색상을 확인하세요.')
    check(icon == null || typeof icon === 'string')
    const values = {}
    if (name !== undefined) values.name = name.trim()
    if (color !== undefined) values.color = color
    if (category && icon !== undefined) values.icon = icon
    check(Object.keys(values).length)
    return values
  }

  router.post('/', async (req, res) => {
    const data = await result(req.db.from(table).insert(validate(req.body, true)).select().single())
    res.status(201).json(data)
  })

  router.put('/:id', async (req, res) => {
    const data = await result(req.db.from(table).update(validate(req.body, false)).eq('id', id(req.params.id)).select().maybeSingle())
    check(data, '항목을 찾을 수 없습니다.', 404)
    res.json(data)
  })

  router.delete('/:id', async (req, res) => {
    const data = await result(req.db.from(table).delete().eq('id', id(req.params.id)).select('id').maybeSingle())
    check(data, '항목을 찾을 수 없습니다.', 404)
    res.json({ ok: true })
  })
  return router
}
