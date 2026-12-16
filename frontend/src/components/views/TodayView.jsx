import { useState } from 'react'
import dayjs from 'dayjs'
import { useApp } from '../../context/AppContext.jsx'
import { api, safe } from '../../api/client.js'
import TodoList from '../TodoList.jsx'

export default function TodayView() {
  const { state, dispatch, visibleTodos } = useApp()
  const [adding, setAdding] = useState(false)
  const [quickTitle, setQuickTitle] = useState('')

  const today = state.currentDate
  const isCategory = state.view === 'category'

  const filtered = visibleTodos.filter(t => isCategory
    ? t.category_id === state.selectedCategoryId : t.due_date === today)

  const handleQuickAdd = safe(async (e) => {
    e.preventDefault()
    if (adding || !quickTitle.trim()) return
    setAdding(true)
    try {
      const payload = {
        title: quickTitle.trim(),
        due_date: isCategory ? null : today,
        is_dateless: isCategory ? true : false,
        category_id: isCategory ? state.selectedCategoryId : null,
      }
      const created = await api.createTodo(payload)
      dispatch({ type: 'ADD_TODO', todo: created })
      setQuickTitle('')
    } finally { setAdding(false) }
  })

  const catName = isCategory
    ? state.categories.find(c => c.id === state.selectedCategoryId)?.name
    : null

  return (
    <div>
      <div className="view-header">
        <h1 className="view-title">
          {isCategory ? catName ?? '카테고리' : `${today === dayjs().format('YYYY-MM-DD') ? '오늘' : '일간'} · ${dayjs(today).format('YYYY년 M월 D일')}`}
        </h1>
        {!isCategory && (
          <div className="view-nav">
            <button onClick={() => dispatch({ type: 'SET_DATE', date: dayjs(today).subtract(1, 'day').format('YYYY-MM-DD') })}>‹</button>
            <button onClick={() => dispatch({ type: 'SET_DATE', date: dayjs().format('YYYY-MM-DD') })}>●</button>
            <button onClick={() => dispatch({ type: 'SET_DATE', date: dayjs(today).add(1, 'day').format('YYYY-MM-DD') })}>›</button>
          </div>
        )}
        <button className="btn btn-primary" style={{ marginLeft: 'auto' }}
          onClick={() => dispatch({ type: 'OPEN_MODAL', modal: { defaultCategoryId: isCategory ? state.selectedCategoryId : null } })}>
          + 추가
        </button>
      </div>

      <form className="quick-add" onSubmit={handleQuickAdd}>
        <span className="quick-add-btn">+</span>
        <input
          readOnly={adding} value={quickTitle}
          onChange={e => setQuickTitle(e.target.value)}
          placeholder={`${isCategory ? (catName ?? '') + ' ' : ''}할 일을 입력하세요...`}
        />
      </form>

      <TodoList todos={filtered} sortBy={isCategory ? 'position' : 'time'} />
    </div>
  )
}
