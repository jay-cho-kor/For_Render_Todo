import { useState } from 'react'
import { useApp } from '../../context/AppContext.jsx'
import { api, safe } from '../../api/client.js'
import TodoList from '../TodoList.jsx'

export default function DatelessView() {
  const { state, dispatch, visibleTodos } = useApp()
  const [adding, setAdding] = useState(false)
  const [quickTitle, setQuickTitle] = useState('')

  const filtered = visibleTodos.filter(t => t.is_dateless)

  const handleQuickAdd = safe(async (e) => {
    e.preventDefault()
    if (adding || !quickTitle.trim()) return
    setAdding(true)
    try {
      const created = await api.createTodo({ title: quickTitle.trim(), is_dateless: true })
      dispatch({ type: 'ADD_TODO', todo: created })
      setQuickTitle('')
    } finally { setAdding(false) }
  })

  return (
    <div>
      <div className="view-header">
        <h1 className="view-title">📋 TODO 목록</h1>
        <button className="btn btn-primary" style={{ marginLeft: 'auto' }}
          onClick={() => dispatch({ type: 'OPEN_MODAL', modal: { defaultDate: null } })}>
          + 추가
        </button>
      </div>

      <form className="quick-add" onSubmit={handleQuickAdd}>
        <span className="quick-add-btn">+</span>
        <input
          readOnly={adding} value={quickTitle}
          onChange={e => setQuickTitle(e.target.value)}
          placeholder="날짜 없이 할 일 입력..."
        />
      </form>

      <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 12, padding: '0 4px' }}>
        날짜 없는 순수 TODO 목록입니다. 편집에서 날짜를 추가하면 오늘/주간/월간 뷰에 자동으로 표시됩니다.
      </div>

      <TodoList todos={filtered} />
    </div>
  )
}
