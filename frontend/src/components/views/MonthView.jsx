import { useMemo, useState } from 'react'
import { compareTodos } from '../../todos.js'
import dayjs from 'dayjs'
import { useApp } from '../../context/AppContext.jsx'
import { api, safe } from '../../api/client.js'

const DAY_LABELS = ['월', '화', '수', '목', '금', '토', '일']

export default function MonthView() {
  const { state, dispatch, visibleTodos } = useApp()
  const [dragOverDate, setDragOverDate] = useState(null)
  const [draggingId, setDraggingId] = useState(null)

  const cur = dayjs(state.currentDate)
  const monthStart = cur.startOf('month')
  const monthEnd = cur.endOf('month')
  const today = dayjs().format('YYYY-MM-DD')

  const startOffset = (monthStart.day() + 6) % 7
  const totalCells = Math.ceil((startOffset + monthEnd.date()) / 7) * 7
  const cells = Array.from({ length: totalCells }, (_, i) => {
    const date = monthStart.subtract(startOffset, 'day').add(i, 'day')
    return { date, dateStr: date.format('YYYY-MM-DD'), inMonth: date.month() === cur.month() }
  })

  const todosByDay = useMemo(() => {
    const map = {}
    visibleTodos.forEach(t => {
      if (!t.due_date) return
      if (!map[t.due_date]) map[t.due_date] = []
      map[t.due_date].push(t)
    })
    Object.values(map).forEach(items => items.sort((a,b) => compareTodos(a,b,true)))
    return map
  }, [visibleTodos])

  const handleDragStart = (e, t) => {
    e.stopPropagation()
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

  const handleAddOnDay = safe(async (dateStr) => {
    const title = prompt(`${dateStr} — 할 일 제목`)
    if (!title?.trim()) return
    const created = await api.createTodo({ title: title.trim(), due_date: dateStr })
    dispatch({ type: 'ADD_TODO', todo: created })
  })

  const toggle = safe(async id => {
    const result = await api.toggleTodo(id)
    dispatch({ type: 'TOGGLE_TODO', id, result })
  })

  return (
    <div>
      <div className="view-header">
        <h1 className="view-title">🗓 {cur.format('YYYY년 M월')}</h1>
        <div className="view-nav">
          <button onClick={() => dispatch({ type: 'SET_DATE', date: cur.subtract(1, 'month').format('YYYY-MM-DD') })}>‹</button>
          <button onClick={() => dispatch({ type: 'SET_DATE', date: dayjs().format('YYYY-MM-DD') })}>●</button>
          <button onClick={() => dispatch({ type: 'SET_DATE', date: cur.add(1, 'month').format('YYYY-MM-DD') })}>›</button>
        </div>
        <button className="btn btn-primary" style={{ marginLeft: 'auto' }}
          onClick={() => dispatch({ type: 'OPEN_MODAL', modal: {} })}>
          + 추가
        </button>
      </div>

      <div className="month-day-labels">
        {DAY_LABELS.map(d => <div key={d} className="month-day-label">{d}</div>)}
      </div>
      <div className="month-grid">
        {cells.map(({ date, dateStr, inMonth }) => {
          const dayTodos = todosByDay[dateStr] || []
          const isToday = dateStr === today
          const isOver = dragOverDate === dateStr
          return (
            <div
              key={dateStr}
              className={`month-cell${!inMonth ? ' other-month' : ''}${isToday ? ' today-cell' : ''}${isOver ? ' is-drag-over' : ''}`}
              onDragOver={e => { e.preventDefault(); setDragOverDate(dateStr) }}
              onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget)) setDragOverDate(null) }}
              onDrop={e => handleDrop(e, dateStr)}
              onDoubleClick={() => handleAddOnDay(dateStr)}
            >
              <div className="month-day-num">{date.date()}</div>
              {dayTodos.slice(0, 3).map(t => (
                <div
                  key={t.id}
                  draggable
                  onDragStart={e => handleDragStart(e, t)}
                  onDragEnd={handleDragEnd}
                  className={`month-todo-chip${t.is_completed ? ' done' : ''}${draggingId === t.id ? ' is-dragging-src' : ''}`}
                  onClick={e => { e.stopPropagation(); dispatch({ type: 'DETAIL', id: t.id }) }}
                  onDoubleClick={e => e.stopPropagation()}
                  title={t.title}
                  style={{ background: t.is_completed ? undefined : (t.category_color || 'var(--accent)'), cursor: 'grab' }}
                >
                  <input type="checkbox" checked={t.is_completed} aria-label={t.title + ' 완료'}
                    onClick={e => e.stopPropagation()} onChange={() => toggle(t.id)} />
                  {t.title}
                </div>
              ))}
              {dayTodos.length > 3 && (
                <button className="month-more" onClick={() => dispatch({type:'SET_VIEW', view:'today', date:dateStr})}>+{dayTodos.length - 3}개 더</button>
              )}
            </div>
          )
        })}
      </div>
      <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 8 }}>
        할 일을 드래그해서 다른 날로 이동 · 셀 더블클릭으로 빠른 추가
      </div>
    </div>
  )
}
