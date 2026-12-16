import { useMemo, useState } from 'react'
import { DndContext, useDraggable, useDroppable, DragOverlay, PointerSensor, useSensor, useSensors } from '@dnd-kit/core'
import { useApp } from '../../context/AppContext.jsx'
import { api, safe } from '../../api/client.js'

const QUADRANTS = [
  { q: 1, label: '🔴 Do', sub: '긴급 + 중요', cls: 'q1' },
  { q: 2, label: '🔵 Schedule', sub: '중요 · 긴급하지 않음', cls: 'q2' },
  { q: 3, label: '🟠 Delegate', sub: '긴급 · 중요하지 않음', cls: 'q3' },
  { q: 4, label: '🟢 Eliminate', sub: '긴급하지도 중요하지도 않음', cls: 'q4' },
]

function MatrixTodo({ t }) {
  const { dispatch } = useApp()
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `mt-${t.id}`,
    data: { todoId: t.id },
  })

  const handleCheck = safe(async (e) => {
    e.stopPropagation()
    const result = await api.toggleTodo(t.id)
    dispatch({ type: 'TOGGLE_TODO', id: t.id, result })
  })

  return (
    <div
      ref={setNodeRef}
      className={`matrix-todo ${t.is_completed ? 'done' : ''}`}
      style={{ opacity: isDragging ? 0 : 1 }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 6 }}>
        <span
          {...attributes}
          {...listeners}
          style={{ cursor: 'grab', opacity: 0.4, fontSize: 14, flexShrink: 0, paddingTop: 2 }}
        >⠿</span>
        <input
          type="checkbox"
          aria-label={t.title + ' 완료'}
          checked={t.is_completed}
          onChange={handleCheck}
          style={{ cursor: 'pointer', flexShrink: 0, marginTop: 3 }}
        />
        <div style={{ flex: 1, minWidth: 0 }}>
          <button onClick={() => dispatch({type:'DETAIL', id:t.id})} style={{ textAlign:'left', wordBreak: 'break-word', textDecoration: t.is_completed ? 'line-through' : 'none', opacity: t.is_completed ? 0.5 : 1 }}>
            {t.title}
          </button>
          {t.notes && (
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2, whiteSpace: 'pre-wrap' }}>{t.notes}</div>
          )}
          {(t.due_date || t.tags?.length > 0 || t.category_name) && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4, alignItems: 'center' }}>
              {t.due_date && <span style={{ fontSize: 11, opacity: 0.7 }}>📅 {t.due_date}</span>}
              {t.category_name && (
                <span style={{ fontSize: 10, background: (t.category_color || 'var(--accent)') + '22', color: t.category_color || 'var(--accent)', padding: '1px 6px', borderRadius: 10, fontWeight: 500 }}>
                  {t.category_name}
                </span>
              )}
              {t.tags?.map(tg => (
                <span key={tg.id} style={{ fontSize: 10, background: tg.color + '22', color: tg.color, padding: '1px 6px', borderRadius: 10 }}>{tg.name}</span>
              ))}
            </div>
          )}
        </div>
        <button
          onClick={() => dispatch({ type: 'OPEN_MODAL', modal: { todo: t } })}
          style={{ flexShrink: 0, opacity: 0.4, fontSize: 13, padding: '0 2px' }}
          title="편집"
        >✎</button>
      </div>
    </div>
  )
}

function QuadrantZone({ q, label, sub, cls, todos }) {
  const { dispatch } = useApp()
  const { setNodeRef, isOver } = useDroppable({ id: `quadrant-${q}` })

  return (
    <div ref={setNodeRef} className={`matrix-quadrant ${cls}${isOver ? ' is-drag-over' : ''}`}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <div className="matrix-quadrant-title">
          {label}
          <span style={{ fontWeight: 400, fontSize: 11, marginLeft: 6 }}>— {sub}</span>
        </div>
        <button
          onClick={() => dispatch({ type: 'OPEN_MODAL', modal: { defaultQuadrant: q || null } })}
          style={{ fontSize: 11, color: 'var(--text-muted)', padding: '2px 6px' }}
        >+ 추가</button>
      </div>
      {todos.length === 0 && (
        <div style={{ fontSize: 12, opacity: 0.4, padding: '8px 0' }}>할 일 없음</div>
      )}
      {todos.map(t => <MatrixTodo key={t.id} t={t} />)}
    </div>
  )
}

export default function MatrixView() {
  const { state, dispatch, visibleTodos } = useApp()
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))
  const [activeTodoId, setActiveTodoId] = useState(null)

  const byQuadrant = useMemo(() => {
    const map = { 0: [], 1: [], 2: [], 3: [], 4: [] }
    visibleTodos.forEach(t => {
      map[t.eisenhower_quadrant ?? 0].push(t)
    })
    Object.values(map).forEach(items => items.sort((a,b) => Number(a.is_completed) - Number(b.is_completed)))
    return map
  }, [visibleTodos])

  const activeTodo = activeTodoId ? state.todos.find(t => t.id === activeTodoId) : null

  const handleDragStart = ({ active }) => {
    setActiveTodoId(active.data?.current?.todoId ?? null)
  }

  const handleDragEnd = safe(async ({ active, over }) => {
    setActiveTodoId(null)
    if (!over) return
    const todoId = active.data?.current?.todoId
    const newQ = Number(String(over.id).replace('quadrant-', ''))
    if (!todoId || !Number.isInteger(newQ)) return
    const todo = state.todos.find(t => t.id === todoId)
    if (!todo || (todo.eisenhower_quadrant ?? 0) === newQ) return
    const updated = await api.updateTodo(todoId, { eisenhower_quadrant: newQ || null })
    dispatch({ type: 'UPDATE_TODO', todo: updated })
  })

  return (
    <DndContext
      sensors={sensors}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setActiveTodoId(null)}
    >
      <div>
        <div className="view-header">
          <h1 className="view-title">⊞ 아이젠하워 매트릭스</h1>
          <button className="btn btn-primary" style={{ marginLeft: 'auto' }}
            onClick={() => dispatch({ type: 'OPEN_MODAL', modal: {} })}>
            + 추가
          </button>
        </div>
        <QuadrantZone q={0} cls="unassigned" label="미분류" sub="아래 사분면으로 드래그" todos={byQuadrant[0]} />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', marginBottom: 4, gap: 12 }}>
          <div style={{ textAlign: 'center', fontSize: 12, fontWeight: 600, color: 'var(--danger)' }}>⚡ 긴급</div>
          <div style={{ textAlign: 'center', fontSize: 12, fontWeight: 600, color: 'var(--text-muted)' }}>⏳ 긴급하지 않음</div>
        </div>
        <div className="matrix-grid">
          {QUADRANTS.map(({ q, label, sub, cls }) => (
            <QuadrantZone key={q} q={q} label={label} sub={sub} cls={cls} todos={byQuadrant[q]} />
          ))}
        </div>
      </div>

      <DragOverlay dropAnimation={null}>
        {activeTodo ? (
          <div className="matrix-todo" style={{ boxShadow: 'var(--shadow-lg)', opacity: 0.9, background: 'white', cursor: 'grabbing' }}>
            <span style={{ opacity: 0.4, marginRight: 6 }}>⠿</span>
            {activeTodo.title}
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  )
}
