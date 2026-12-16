import express from 'express'
import requireAuth, { saveTokens } from '../middleware/requireAuth.js'
import { authClient, oauthClient } from '../db/supabase.js'
import { check } from '../middleware/errors.js'

const router = express.Router()
const frontend = process.env.FRONTEND_URL || 'http://localhost:5173'
const backendOrigin = process.env.BACKEND_URL || ('http://localhost:' + (process.env.PORT || 3000))
const callback = backendOrigin + '/oauth/callback'
const regenerate = req => new Promise((resolve, reject) =>
  req.session.regenerate(err => err ? reject(err) : resolve()))

router.get('/google', async (req, res) => {
  console.log('[/google] starting OAuth, callback:', callback)
  const storage = {}
  const { data, error } = await oauthClient(storage).signInWithOAuth({
    provider: 'google', options: { redirectTo: callback, skipBrowserRedirect: true },
  })
  if (error || !data.url) {
    console.log('[/google] FAIL signInWithOAuth error:', error?.message)
    return res.redirect(frontend + '?error=auth')
  }
  const pkce = Buffer.from(JSON.stringify({ storage, exp: Date.now() + 600000 })).toString('base64url')
  res.cookie('_oauth', pkce, { httpOnly: true, secure: true, sameSite: 'lax', maxAge: 600000 })
  console.log('[/google] redirecting to Google, _oauth cookie set')
  res.redirect(data.url)
})

export async function oauthCallback(req, res) {
  const hasCode = typeof req.query.code === 'string'
  const rawPkce = (req.headers.cookie || '').split(';').map(s => s.trim())
    .find(s => s.startsWith('_oauth='))
  const pkceB64 = rawPkce ? rawPkce.slice('_oauth='.length) : null
  console.log('[callback] hasCode:', hasCode, '_oauth cookie present:', !!pkceB64, 'query.error:', req.query.error)
  res.clearCookie('_oauth')

  const fail = (reason) => { console.log('[callback] FAIL:', reason); return res.redirect(frontend + '?error=auth') }
  if (!hasCode && !req.query.error) {
    console.log('[callback] no code, no error — plain redirect to frontend')
    return res.redirect(frontend)
  }
  if (!hasCode) return fail('no-code query=' + JSON.stringify(req.query))
  if (!pkceB64) return fail('no-pkce-cookie')

  let pkce
  try { pkce = JSON.parse(Buffer.from(pkceB64, 'base64url').toString()) }
  catch (e) { return fail('invalid-pkce-cookie: ' + e.message) }
  if (pkce.exp < Date.now()) return fail('pkce-expired')

  console.log('[callback] exchanging code for session...')
  const { data, error } = await oauthClient(pkce.storage).exchangeCodeForSession(req.query.code)
  console.log('[callback] exchange result — error:', error?.message ?? null, 'has session:', !!data?.session)
  if (error || !data.session) return fail('exchange: ' + (error?.message ?? 'no-session'))

  console.log('[callback] regenerating session...')
  await regenerate(req)
  console.log('[callback] new sid:', req.session.id)
  saveTokens(req, data.session)
  console.log('[callback] tokens saved, session.auth set:', !!req.session.auth)
  req.session.save(err => {
    if (err) console.log('[callback] save-error:', err?.message)
    else console.log('[callback] session saved OK, sid:', req.session.id)
    // Use a 200 HTML page with JS redirect instead of 302.
    // Render's reverse proxy strips Set-Cookie from 302 redirect responses,
    // so the session cookie never reaches the browser via res.redirect().
    res.send(`<!doctype html><html><head>
<script>window.location.replace(${JSON.stringify(frontend)})</script>
</head><body>Redirecting...</body></html>`)
  })
}

router.post('/email', async (req, res) => {
  console.log('[/email] attempting email login')
  const { email, password } = req.body ?? {}
  check(typeof email === 'string' && typeof password === 'string' && email.trim() && password)
  const { data, error } = await authClient().signInWithPassword({ email: email.trim(), password })
  check(!error && data.session, '이메일과 비밀번호를 확인해 주세요.', 401)
  await regenerate(req)
  saveTokens(req, data.session)
  console.log('[/email] login OK, sid:', req.session.id)
  res.json({ ok: true })
})

router.get('/me', (req, res, next) => {
  console.log('[/me] sid:', req.session?.id ?? 'NO-SESSION', 'has auth:', !!req.session?.auth)
  next()
}, requireAuth, async (req, res) => {
  console.log('[/me] requireAuth passed, calling Supabase getUser')
  const { data: { user }, error } = await authClient().getUser(req.session.auth.access)
  console.log('[/me] getUser result — error:', error?.message ?? null, 'user.id:', user?.id?.slice(0, 8))
  check(!error && user && user.id === req.session.auth.userId, '다시 로그인해 주세요.', 401)
  res.json({ id: user.id, email: user.email, name: user.user_metadata?.full_name || user.email,
    avatar_url: user.user_metadata?.avatar_url })
})

router.post('/logout', async (req, res) => {
  console.log('[/logout] destroying session:', req.session?.id?.slice(0, 8))
  const token = req.session.auth?.access
  req.session.destroy(() => {})
  res.clearCookie('todo.sid')
  if (token) {
    try {
      await fetch(process.env.SUPABASE_URL + '/auth/v1/logout?scope=local', {
        method: 'POST', signal: AbortSignal.timeout(5000),
        headers: { apikey: process.env.SUPABASE_PUBLISHABLE_KEY, Authorization: 'Bearer ' + token },
      })
    } catch { /* Local session was already destroyed. */ }
  }
  res.json({ ok: true })
})

export default router
