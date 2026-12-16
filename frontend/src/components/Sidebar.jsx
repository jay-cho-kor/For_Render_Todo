import { useState } from 'react'
import { useApp } from '../context/AppContext.jsx'
import { api, safe } from '../api/client.js'

const VIEWS = [
  { id: 'today',    label: '오늘', icon: '☀️' },
  { id: 'week',     label: '주간', icon: '📅' },
  { id: 'month',    label: '월간', icon: '🗓' },
  { id: 'dateless', label: 'TODO', icon: '📋' },
  { id: 'matrix',   label: '매트릭스', icon: '⊞' },
]

export default function Sidebar() {
  const { state, dispatch } = useApp()
  const [addingCat, setAddingCat] = useState(false)
  const [catName, setCatName] = useState('')
  const [catColor, setCatColor] = useState('#6366f1')

  const handleLogout = safe(async () => {
    await api.logout()
    window.location.reload()
  })

  const handleAddCategory = safe(async (e) => {
    e.preventDefault()
    if (!catName.trim()) return
    const cat = await api.createCategory({ name: catName.trim(), color: catColor })
    dispatch({ type: 'ADD_CATEGORY', category: cat })
    setCatName(''); setAddingCat(false)
  })

  const handleDeleteCategory = safe(async (id) => {
    if (!confirm('카테고리를 삭제하면 소속 할 일의 카테고리가 해제됩니다. 계속할까요?')) return
    await api.deleteCategory(id)
    dispatch({ type: 'DELETE_CATEGORY', id })
    if (state.selectedCategoryId === id) dispatch({ type: 'SET_VIEW', view: 'today' })
  })

  return (
    <aside className="sidebar">
      <div className="sidebar-logo">{state.user?.name}의 할 일</div>

      <div className="sidebar-section">
        <div className="sidebar-section-label">뷰</div>
        {VIEWS.map(v => (
          <div
            key={v.id}
            className={`sidebar-item ${state.view === v.id && !state.selectedCategoryId ? 'active' : ''}`}
            onClick={() => dispatch({ type: 'SET_VIEW', view: v.id })}
          >
            <span>{v.icon}</span> {v.label}
          </div>
        ))}
      </div>

      <div className="sidebar-section" style={{ marginTop: 8 }}>
        <div className="sidebar-section-label">카테고리</div>
        {state.categories.map(c => (
          <div
            key={c.id}
            className={`sidebar-item ${state.view === 'category' && state.selectedCategoryId === c.id ? 'active' : ''}`}
            onClick={() => dispatch({ type: 'SET_CATEGORY_VIEW', id: c.id })}
            title={c.name}
          >
            <span className="dot" style={{ background: c.color }} />
            <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.name}</span>
            <button
              style={{ opacity: 0, transition: 'opacity 0.1s', fontSize: 12, color: 'var(--sidebar-muted)' }}
              className="cat-delete-btn"
              onClick={e => { e.stopPropagation(); handleDeleteCategory(c.id) }}
            >×</button>
          </div>
        ))}
        {addingCat ? (
          <form onSubmit={handleAddCategory} style={{ padding: '4px 12px' }}>
            <div className="inline-input-row">
              <input
                className="inline-input"
                placeholder="카테고리 이름"
                value={catName}
                onChange={e => setCatName(e.target.value)}
                autoFocus
                style={{ background: '#2a2a2a', border: '1px solid #3a3a3a', color: 'var(--sidebar-text)' }}
              />
              <input type="color" value={catColor} onChange={e => setCatColor(e.target.value)}
                style={{ width: 32, height: 32, border: 'none', background: 'none', cursor: 'pointer', padding: 0 }} />
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="submit" className="btn btn-primary" style={{ flex: 1, fontSize: 12, padding: '4px 8px' }}>추가</button>
              <button type="button" onClick={() => setAddingCat(false)}
                style={{ fontSize: 12, color: 'var(--sidebar-muted)', padding: '4px 8px' }}>취소</button>
            </div>
          </form>
        ) : (
          <div className="sidebar-add-btn" onClick={() => setAddingCat(true)}>
            <span style={{ fontSize: 16 }}>+</span> 카테고리 추가
          </div>
        )}
      </div>

      <div className="sidebar-user">
        <span className="sidebar-avatar" aria-hidden="true">{state.user?.name?.slice(0, 1).toUpperCase()}</span>
        <span className="sidebar-user-name">{state.user?.name}</span>
        <button className="sidebar-logout" onClick={handleLogout}>로그아웃</button>
      </div>

      <style>{`
        .sidebar-item:hover .cat-delete-btn { opacity: 1 !important }
      `}</style>
    </aside>
  )
}
