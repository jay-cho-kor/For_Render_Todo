import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import session from 'express-session'
import { fileURLToPath } from 'url'
import path from 'path'
import authRouter, { oauthCallback } from './routes/auth.js'
import labelsRouter from './routes/labels.js'
import todosRouter from './routes/todos.js'
import { check, errorHandler } from './middleware/errors.js'

const frontend = process.env.FRONTEND_URL || 'http://localhost:5173'
const port = Number(process.env.PORT || 3000)
if (!process.env.SESSION_SECRET) throw new Error('SESSION_SECRET 설정이 필요합니다.')

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const frontendDist = path.join(__dirname, '../../frontend/dist')

console.log('[startup] FRONTEND_URL:', process.env.FRONTEND_URL)
console.log('[startup] BACKEND_URL:', process.env.BACKEND_URL)
console.log('[startup] cookie.secure will be:', frontend.startsWith('https:'))

const app = express()
app.use(cors({ origin: frontend, credentials: true }))
app.use((req, res, next) => {
  res.set('Cache-Control', 'no-store')
  if (req.method !== 'GET' && req.headers.origin && req.headers.origin !== frontend) {
    return res.status(403).json({ error: '허용되지 않은 요청입니다.' })
  }
  next()
})
app.use(express.json())
app.get('/api/health', (_req, res) => res.json({ ok: true, database: 'supabase' }))

app.use(session({
  name: 'todo.sid',
  secret: process.env.SESSION_SECRET,
  resave: false, saveUninitialized: false,
  cookie: { secure: frontend.startsWith('https:'), httpOnly: true, sameSite: 'lax', maxAge: 7 * 86400000 },
}))

// Log every incoming request with cookie presence
app.use((req, res, next) => {
  const cookies = req.headers.cookie || ''
  const hasSid = cookies.includes('todo.sid=')
  const hasOauth = cookies.includes('_oauth=')
  console.log(`[req] ${req.method} ${req.path} | sid:${hasSid} _oauth:${hasOauth} | session.auth:${!!req.session?.auth}`)
  next()
})

app.get('/oauth/callback', oauthCallback)
app.get('/', (req, res, next) => {
  if (typeof req.query.code === 'string') return oauthCallback(req, res)
  next()
})
app.use('/api', (req, res, next) => {
  const expected = req.get('X-Todo-Account')
  check(!expected || expected === req.session.auth?.userId, '로그인한 계정이 바뀌었습니다.', 409)
  next()
})
app.use('/api/auth', authRouter)
app.use('/api/todos', todosRouter)
app.use('/api/categories', labelsRouter('categories'))
app.use('/api/tags', labelsRouter('tags'))
app.use(express.static(frontendDist))
app.get('/*path', (_req, res) => res.sendFile(path.join(frontendDist, 'index.html')))
app.use(errorHandler)
app.listen(port, '0.0.0.0', () => console.log(`Server: http://localhost:${port}`))
