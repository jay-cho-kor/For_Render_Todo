import express from 'express'
import requireAuth, { saveTokens } from '../middleware/requireAuth.js'
import { authClient, oauthClient } from '../db/supabase.js'
import { check } from '../middleware/errors.js'

const router = express.Router()
const frontend = process.env.FRONTEND_URL || 'http://localhost:5173'
// BACKEND_URL must match the Supabase Site URL (without trailing slash).
// Local: http://localhost:3000  |  Render: https://your-app.onrender.com
const backendOrigin = process.env.BACKEND_URL || ('http://localhost:' + (process.env.PORT || 3000))
const callback = backendOrigin + '/oauth/callback'
const regenerate = req => new Promise((resolve, reject) =>
  req.session.regenerate(err => err ? reject(err) : resolve()))

router.get('/google', async (req, res) => {
  const storage = {}
  const { data, error } = await oauthClient(storage).signInWithOAuth({
    provider: 'google', options: { redirectTo: callback, skipBrowserRedirect: true },
  })
  if (error || !data.url) return res.redirect(frontend + '?error=auth')
  // Store PKCE verifier in a dedicated cookie — more reliable than session across OAuth redirects.
  const pkce = Buffer.from(JSON.stringify({ storage, exp: Date.now() + 600000 })).toString('base64url')
  res.cookie('_oauth', pkce, { httpOnly: true, secure: true, sameSite: 'lax', maxAge: 600000 })
  res.redirect(data.url)
})

// The Supabase project Site URL points at /oauth/callback, never at React.
export async function oauthCallback(req, res) {
  const hasCode = typeof req.query.code === 'string'
  // Parse the PKCE cookie manually (no cookie-parser dependency needed).
  const rawPkce = (req.headers.cookie || '').split(';').map(s => s.trim())
    .find(s => s.startsWith('_oauth='))
  const pkceB64 = rawPkce ? rawPkce.slice('_oauth='.length) : null
  res.clearCookie('_oauth')

  const fail = (reason) => { console.log('[oauth/callback] FAIL:', reason); return res.redirect(frontend + '?error=auth') }
  if (!hasCode && !req.query.error) return res.redirect(frontend)
  if (!hasCode) return fail('no-code query=' + JSON.stringify(req.query))
  if (!pkceB64) return fail('no-pkce-cookie')

  let pkce
  try { pkce = JSON.parse(Buffer.from(pkceB64, 'base64url').toString()) }
  catch { return fail('invalid-pkce-cookie') }
  if (pkce.exp < Date.now()) return fail('pkce-expired')

  const { data, error } = await oauthClient(pkce.storage).exchangeCodeForSession(req.query.code)
  if (error || !data.session) return fail('exchange: ' + (error?.message ?? 'no-session'))
  await regenerate(req)
  saveTokens(req, data.session)
  console.log('[oauth/callback] SUCCESS sid:', req.session.id, 'user:', data.session.user?.email)
  req.session.save(err => {
    if (err) console.log('[oauth/callback] save-error:', err?.message)
    res.redirect(frontend)
  })
}

router.post('/email', async (req, res) => {
  const { email, password } = req.body ?? {}
  check(typeof email === 'string' && typeof password === 'string' && email.trim() && password)
  const { data, error } = await authClient().signInWithPassword({ email: email.trim(), password })
  check(!error && data.session, '이메일과 비밀번호를 확인해 주세요.', 401)
  await regenerate(req)
  saveTokens(req, data.session)
  res.json({ ok: true })
})

router.get('/me', (req, res, next) => {
  console.log('[/me] sid:', req.session?.id?.slice(0, 8), 'has auth:', !!req.session?.auth)
  next()
}, requireAuth, async (req, res) => {
  const { data: { user }, error } = await authClient().getUser(req.session.auth.access)
  check(!error && user && user.id === req.session.auth.userId, '다시 로그인해 주세요.', 401)
  res.json({ id: user.id, email: user.email, name: user.user_metadata?.full_name || user.email,
    avatar_url: user.user_metadata?.avatar_url })
})

router.post('/logout', async (req, res) => {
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
