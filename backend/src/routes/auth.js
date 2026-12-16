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
  const oauth = { storage: {}, expires: Date.now() + 600000 }
  req.session.oauth = oauth
  const { data, error } = await oauthClient(oauth.storage).signInWithOAuth({
    provider: 'google', options: { redirectTo: callback, skipBrowserRedirect: true },
  })
  console.log('[oauth/google] callbackURL:', callback, '| error:', error?.message ?? 'none')
  if (error || !data.url) return res.redirect(frontend + '?error=auth')
  res.redirect(data.url)
})

// The Supabase project Site URL points at /oauth/callback, never at React.
export async function oauthCallback(req, res) {
  const oauth = req.session.oauth
  const hasCode = typeof req.query.code === 'string'
  console.log('[oauth/callback] path:', req.path, '| session.oauth:', oauth ? 'EXISTS' : 'MISSING', '| hasCode:', hasCode, '| query.error:', req.query.error ?? 'none')
  delete req.session.oauth
  const fail = (reason) => { console.log('[oauth/callback] FAIL:', reason); return res.redirect(frontend + '?error=auth') }
  if (!oauth && !hasCode && !req.query.error) return res.redirect(frontend)
  if (!oauth) return fail('no-session')
  if (oauth.expires < Date.now()) return fail('expired')
  if (!hasCode) return fail('no-code query=' + JSON.stringify(req.query))
  const { data, error } = await oauthClient(oauth.storage).exchangeCodeForSession(req.query.code)
  if (error || !data.session) return fail('exchange: ' + (error?.message ?? 'no-session'))
  await regenerate(req)
  saveTokens(req, data.session)
  res.redirect(frontend)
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

router.get('/me', requireAuth, async (req, res) => {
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
