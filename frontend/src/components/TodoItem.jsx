import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useApp } from '../context/AppContext.jsx'
import { api, safe } from '../api/client.js'
import dayjs from 'dayjs'

const Q_LABELS = { 1: 'Do', 2: 'Schedule', 3: 'Delegate', 4: 'Eliminate' }

export default function TodoItem({ todo, depth, hasChildren, expanded, searching }) {
  const { state, dispatch } = useApp()
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: todo.id })
  const style = { transform: CSS.Transform.toString(transform), transition, marginLeft: Math.min(depth * 26, 300) }
  const handleToggle = safe(async () => {
    const result = await api.toggleTodo(todo.id)
    dispatch({ type: 'TOGGLE_TODO', id: todo.id, result })
  })
  const handleCollapseToggle = safe(async () => {
    const updated = await api.updateTodo(todo.id, { is_collapsed: expanded })
    dispatch({ type: 'UPDATE_TODO', todo: updated })
  })
  const openEdit = () => dispatch({ type: 'OPEN_MODAL', modal: { todo } })
  const openAddChild = () => dispatch({ type: 'OPEN_MODAL', modal: {
    parentId: todo.id, defaultCategoryId: todo.category_id, defaultDate: todo.due_date,
  } })
  const handleDelete = safe(async () => {
    const nested = state.todos.some(t => t.parent_id === todo.id)
    if (!confirm(`"${todo.title}"을(를) 삭제할까요?${nested ? ' 하위 항목도 함께 삭제됩니다.' : ''}`)) return
    await api.deleteTodo(todo.id)
    dispatch({ type: 'DELETE_TODO', id: todo.id })
  })

  const today = dayjs().format('YYYY-MM-DD')
  const isOverdue = todo.due_date && todo.due_date < today && !todo.is_completed
  const isToday  = todo.due_date === today
  const dateClass = isOverdue ? 'meta-date overdue' : isToday ? 'meta-date today' : 'meta-date'

  return (
    <div ref={setNodeRef} style={style}>
      <div className={`todo-item ${todo.is_completed ? 'is-completed' : ''} ${isDragging ? 'is-dragging' : ''}`}>
        <span className="drag-handle" {...attributes} {...listeners}>⠿</span>

        {hasChildren
          ? <button className="collapse-btn" aria-label={expanded ? "접기" : "펼치기"} aria-expanded={expanded} disabled={searching} onClick={handleCollapseToggle}>{expanded ? '▾' : '▸'}</button>
          : <span className="collapse-placeholder" />}

        <input type="checkbox" aria-label={todo.title + ' 완료'} className="todo-checkbox" checked={todo.is_completed} onChange={handleToggle} />

        <div className="todo-body">
          <button className="todo-title" onClick={() => dispatch({type:'DETAIL',id:todo.id})}>{todo.title}</button>
          {(todo.due_date || todo.start_time || todo.duration_minutes || todo.tags?.length > 0 || todo.eisenhower_quadrant || todo.category_name) && (
            <div className="todo-meta">
              {todo.due_date && <span className={dateClass}>📅 {todo.due_date}</span>}
              {todo.start_time && <span className="meta-time">⏰ {todo.start_time}</span>}
              {todo.duration_minutes && <span className="meta-duration">⏱ {todo.duration_minutes}분</span>}
              {todo.category_name && (
                <span className="badge badge-category" style={{ background: (todo.category_color || '#6366f1') + '22', color: todo.category_color || '#6366f1' }}>
                  {todo.category_name}
                </span>
              )}
              {todo.tags?.map(t => (
                <span key={t.id} className="badge" style={{ background: t.color + '22', color: t.color }}>{t.name}</span>
              ))}
              {todo.eisenhower_quadrant && (
                <span className={`badge badge-q${todo.eisenhower_quadrant}`}>{Q_LABELS[todo.eisenhower_quadrant]}</span>
              )}
            </div>
          )}
        </div>

        <div className="todo-actions">
          <button className="todo-action-btn" onClick={openAddChild} title="하위 추가">+</button>
          <button className="todo-action-btn" onClick={openEdit} title="편집">✎</button>
          <button className="todo-action-btn danger" onClick={handleDelete} title="삭제">×</button>
        </div>
      </div>
    </div>
  )
}
