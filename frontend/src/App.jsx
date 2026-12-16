import { useEffect } from 'react'
import { useApp } from './context/AppContext.jsx'
import { api } from './api/client.js'
import Login from './components/Login.jsx'
import Layout from './components/Layout.jsx'

export default function App() {
  const { state, loadAll } = useApp()

  useEffect(() => { loadAll() }, [loadAll])

  // A login or logout in another tab replaces the shared session cookie.
  useEffect(() => {
    if (state.isLoading || state.error) return
    const account = state.user?.id ?? null
    let active = true
    const verifyAccount = async () => {
      if (document.visibilityState === 'hidden') return
      try {
        const user = await api.me()
        if (active && user.id !== account) window.location.reload()
      } catch (err) {
        if (active && account && err.status === 401) window.location.reload()
      }
    }
    const channel = window.BroadcastChannel && new window.BroadcastChannel('todo-account')
    if (channel) {
      channel.onmessage = event => {
        if (event.data !== account) verifyAccount()
      }
      channel.postMessage(account)
    }
    document.addEventListener('visibilitychange', verifyAccount)
    return () => {
      active = false
      channel?.close()
      document.removeEventListener('visibilitychange', verifyAccount)
    }
  }, [state.user, state.isLoading, state.error])

  if (state.isLoading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', color: 'var(--text-muted)' }}>
        Loading...
      </div>
    )
  }

  if (state.error) return <div className="login-page"><div role="alert">{state.error} <button className="btn btn-primary" onClick={loadAll}>다시 시도</button></div></div>
  if (!state.user) return <Login />
  return <Layout />
}
