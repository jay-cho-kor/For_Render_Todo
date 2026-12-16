import { useMemo, useState } from 'react'
import { compareTodos } from '../../todos.js'
import dayjs from 'dayjs'
import isoWeek from 'dayjs/plugin/isoWeek.js'
import { useApp } from '../../context/AppContext.jsx'
import { api, safe } from '../../api/client.js'

dayjs.extend(isoWeek)

const DAY_NAMES = ['월', '화', '수', '목', '금', '토', '일']

export default function WeekView() {
  const { state, dispatch, visibleTodos } = useApp()
  const [quickDay, setQuickDay] = useState(null)
  const [adding, setAdding] = useState(false)
  const [quickTitle, setQuickTitle] = useState('')
  const [dragOverDate, setDragOverDate] = useState(null)
  const [draggingId, setDraggingId] = useState(null)

  const weekStart = dayjs(state.currentDate).isoWeekday(1)
  const days = Array.from({ length: 7 }, (_, i) => weekStart.add(i, 'day'))
  const today = dayjs().format('YYYY-MM-DD')

  const todosByDay = useMemo(() => {
    const map = {}
    days.forEach(d => { map[d.format('YYYY-MM-DD')] = [] })
    visibleTodos.forEach(t => {
      if (t.due_date && map[t.due_date]) map[t.due_date].push(t)
    })
    // Sort each day by time
    Object.keys(map).forEach(k => { map[k] = [...map[k]].sort((a,b) => compareTodos(a,b,true)) })
    return map
  }, [visibleTodos, state.currentDate])

  const prevWeek = () => dispatch({ type: 'SET_DATE', date: weekStart.subtract(1, 'week').format('YYYY-MM-DD') })
  const nextWeek = () => dispatch({ type: 'SET_DATE', date: weekStart.add(1, 'week').format('YYYY-MM-DD') })
  const thisWeek = () => dispatch({ type: 'SET_DATE', date: dayjs().format('YYYY-MM-DD') })

  const handleQuickAdd = safe(async (e, date) => {
    e.preventDefault()
    if (adding || !quickTitle.trim()) return
    setAdding(true)
    try {
      const created = await api.createTodo({ title: quickTitle.trim(), due_date: date })
      dispatch({ type: 'ADD_TODO', todo: created })
      setQuickTitle(''); setQuickDay(null)
    } finally { setAdding(false) }
  })

  const handleDragStart = (e, t) => {
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', String(t.id))
    setDraggingId(t.id)
  }

  const handleDragEnd = () => {
    setDraggingId(null)
    setDragOverDate(null)
  }

  const handleDrop = safe(async (e, dateStr) => {
    e.preventDefault()
    setDragOverDate(null)
    const todoId = Number(e.dataTransfer.getData('text/plain'))
    if (!todoId || todoId !== draggingId) return
    const todo = state.todos.find(t => t.id === todoId)
    if (!todo || todo.due_date === dateStr) return
    const updated = await api.updateTodo(todoId, { due_date: dateStr })
    dispatch({ type: 'UPDATE_TODO', todo: updated })
  })

  const toggle = safe(async id => {
    const result = await api.toggleTodo(id)
    dispatch({ type: 'TOGGLE_TODO', id, result })
  })

  return (
    <div>
      <div className="view-header">
        <h1 className="view-title">
          📅 {weekStart.format('M월 D일')} — {weekStart.add(6, 'day').format('M월 D일')}
        </h1>
        <div className="view-nav">
          <button onClick={prevWeek}>‹</button>
          <button onClick={thisWeek}>●</button>
          <button onClick={nextWeek}>›</button>
        </div>
        <button className="btn btn-primary" style={{ marginLeft: 'auto' }}
          onClick={() => dispatch({ type: 'OPEN_MODAL', modal: {} })}>
          + 추가
        </button>
      </div>
      <div className="week-grid">
        {days.map((day, i) => {
          const dateStr = day.format('YYYY-MM-DD')
          const dayTodos = todosByDay[dateStr] || []
          const isToday = dateStr === today
          const isOver = dragOverDate === dateStr
          return (
            <div
              key={dateStr}
              className={`week-col${isOver ? ' is-drag-over' : ''}`}
              onDragOver={e => { e.preventDefault(); setDragOverDate(dateStr) }}
              onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget)) setDragOverDate(null) }}
              onDrop={e => handleDrop(e, dateStr)}
            >
              <div className={`week-col-header ${isToday ? 'today-col' : ''}`}>
                <div style={{ fontSize: 11 }}>{DAY_NAMES[i]}</div>
                <div className="day-num">{day.date()}</div>
              </div>
              {dayTodos.map(t => (
                <div
                  key={t.id}
                  draggable
                  onDragStart={e => handleDragStart(e, t)}
                  onDragEnd={handleDragEnd}
                  className={`week-todo${t.is_completed ? ' done' : ''}${t.due_date < today && !t.is_completed ? ' overdue' : ''}${draggingId === t.id ? ' is-dragging-src' : ''}`}
                  onClick={() => dispatch({ type: 'DETAIL', id: t.id })}
                  title={t.title}
                  style={{
                    cursor: 'grab',
                    borderLeft: t.category_color ? `3px solid ${t.category_color}` : '3px solid transparent',
                    paddingLeft: t.category_color ? 5 : 7,
                  }}>
                  <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    <input type="checkbox" checked={t.is_completed} aria-label={t.title + ' 완료'}
                      onClick={e => e.stopPropagation()} onChange={() => toggle(t.id)} />
                    {t.start_time && <span style={{ opacity: 0.6, fontSize: 10, marginRight: 4 }}>{t.start_time.slice(0, 5)}</span>}
                    {t.title}
                  </div>
                </div>
              ))}
              {quickDay === dateStr ? (
                <form onSubmit={e => handleQuickAdd(e, dateStr)} style={{ marginTop: 4 }}>
                  <input className="form-input" style={{ width: '100%', fontSize: 12, padding: '4px 6px' }}
                    readOnly={adding} value={quickTitle} onChange={e => setQuickTitle(e.target.value)}
                    placeholder="제목..." autoFocus onBlur={() => setQuickDay(null)} />
                </form>
              ) : (
                <button onClick={() => { setQuickDay(dateStr); setQuickTitle('') }}
                  style={{ width: '100%', fontSize: 12, color: 'var(--text-placeholder)', marginTop: 4, padding: '3px 0', textAlign: 'left' }}>
                  + 추가
                </button>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
