import { DndContext, PointerSensor, useSensor, useSensors, closestCenter } from '@dnd-kit/core'
import { SortableContext, arrayMove, verticalListSortingStrategy } from '@dnd-kit/sortable'
import TodoItem from './TodoItem.jsx'
import { useApp } from '../context/AppContext.jsx'
import { api, safe } from '../api/client.js'
import { visibleRows, withoutSubtree } from '../todos.js'

export default function TodoList({ todos, sortBy = 'position' }) {
  const { state, dispatch, refreshTodos } = useApp()
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))
  const searching = Boolean(state.searchQuery.trim() || state.tagId)
  const rows = visibleRows(todos, sortBy === 'time', searching)

  const handleDragEnd = safe(async ({ active, over, delta }) => {
    const item = todos.find(t => t.id === active.id)
    if (!item) return
    const target = todos.find(t => t.id === over?.id)
    let parent = item.parent_id
    if (delta.x < -50 && parent != null) parent = null
    else if (!target || item.id === target.id) return
    else if (delta.x > 50) parent = target.id
    else if (target.parent_id !== item.parent_id) parent = target.parent_id

    if (parent !== item.parent_id) {
      if (parent && !withoutSubtree(state.todos, item.id).some(t => t.id === parent)) return
      const siblings = state.todos.filter(t => t.parent_id === parent)
      const position = siblings.reduce((max, t) => Math.max(max, t.position), 0) + 1
      await api.reorderTodos([{ id: item.id, parent_id: parent, position }])
      const newParent = state.todos.find(t => t.id === parent)
      if (newParent?.is_collapsed) {
        const updated = await api.updateTodo(parent, { is_collapsed: false })
        dispatch({ type: 'UPDATE_TODO', todo: updated })
      }
    } else {
      // Preserve the positions of siblings outside the current view.
      const siblings = rows.map(row => row.todo).filter(t => t.parent_id === parent &&
        t.is_completed === item.is_completed && (sortBy !== 'time' || t.start_time === item.start_time))
      const from = siblings.findIndex(t => t.id === item.id)
      const to = siblings.findIndex(t => t.id === target?.id)
      if (from < 0 || to < 0 || from === to) return
      await api.reorderTodos(arrayMove(siblings, from, to).map((t, i) =>
        ({ id: t.id, position: siblings[i].position, parent_id: parent })))
    }
    await refreshTodos()
  })

  if (!rows.length) return <div className="empty-state">{searching ? '검색 결과가 없습니다.' : '할 일이 없습니다. 위에서 추가하세요.'}</div>
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext items={rows.map(row => row.todo.id)} strategy={verticalListSortingStrategy}>
        <div className="todo-list">
          {rows.map(row => <TodoItem key={row.todo.id} {...row} searching={searching} />)}
        </div>
      </SortableContext>
    </DndContext>
  )
}
