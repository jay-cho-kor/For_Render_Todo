import { authClient, userClient } from '../db/supabase.js'
import { check } from './errors.js'

const refreshing = new Map()

export function saveTokens(req, session) {
  req.session.auth = {
    access: session.access_token, refresh: session.refresh_token, expires: session.expires_at,
    userId: session.user.id,
  }
}

export default async function requireAuth(req, res, next) {
  let auth = req.session.auth
  if (!auth) console.log('[requireAuth] FAIL no session.auth, sid:', req.session?.id ?? 'none')
  check(auth, '로그인이 필요합니다.', 401)
  if (auth.expires < Date.now() / 1000 + 60) {
    // Concurrent list/category/tag requests must not rotate a refresh token twice.
    if (!refreshing.has(req.sessionID)) {
      const pending = authClient().refreshSession({ refresh_token: auth.refresh })
        .finally(() => refreshing.delete(req.sessionID))
      refreshing.set(req.sessionID, pending)
    }
    const { data, error } = await refreshing.get(req.sessionID)
    if (error || !data.session || data.user.id !== auth.userId) {
      if (!error?.status || error.status >= 500) throw error || new Error('Session refresh failed')
      delete req.session.auth
      check(false, '다시 로그인해 주세요.', 401)
    }
    saveTokens(req, data.session)
    auth = req.session.auth
  }
  req.db = userClient(auth.access)
  next()
}
