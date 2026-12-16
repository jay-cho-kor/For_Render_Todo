import { useState } from 'react'
import { useApp } from '../context/AppContext.jsx'
import HelpModal from './HelpModal.jsx'

export default function Header() {
  const { state, dispatch } = useApp()
  const [helpOpen, setHelpOpen] = useState(false)
  return (
    <>
      <header className="top-header">
        <div className="search-bar">
          <span className="search-icon">🔍</span>
          <input
            type="text"
            placeholder="제목 · 메모 · 태그 검색" aria-label="현재 보기 검색" disabled={!!state.detailId}
            value={state.searchQuery}
            onChange={e => dispatch({ type: 'SET_SEARCH', query: e.target.value })}
          />
        </div>
        <select className="tag-filter" aria-label="태그 필터" disabled={!!state.detailId} value={state.tagId || ''}
          onChange={e => dispatch({ type: 'FILTER_TAG', id: Number(e.target.value) || null })}>
          <option value="">모든 태그</option>
          {state.tags.map(t => <option value={t.id} key={t.id}>{t.name}</option>)}
        </select>
        <button
          onClick={() => setHelpOpen(true)}
          style={{ marginLeft: 12, opacity: 0.6, fontSize: 14, padding: '4px 10px', borderRadius: 20, border: '1px solid var(--border)', background: 'none', cursor: 'pointer', color: 'var(--text-secondary)', flexShrink: 0 }}
          title="사용법"
        >? 도움말</button>
      </header>
      {helpOpen && <HelpModal onClose={() => setHelpOpen(false)} />}
    </>
  )
}
