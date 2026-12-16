import { useState } from 'react'
import { useApp } from '../context/AppContext.jsx'
import { api, safe } from '../api/client.js'
import { compareTodos } from '../todos.js'

export default function TodoDetail({ todo }) {
  const { state, dispatch } = useApp()
  const [notes, setNotes] = useState(todo.notes || '')
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)
  const children = state.todos.filter(t => t.parent_id === todo.id).sort(compareTodos)
  const parent = state.todos.find(t => t.id === todo.parent_id)
  const open = id => dispatch({ type: 'DETAIL', id })
  const save = async () => {
    setBusy(true)
    try {
      const updated = await api.updateTodo(todo.id, { notes: notes || null })
      dispatch({ type: 'UPDATE_TODO', todo: updated })
    } finally { setBusy(false) }
  }
  const add = safe(async e => {
    e.preventDefault()
    if (busy || !title.trim()) return
    setBusy(true)
    try {
      const created = await api.createTodo({ title: title.trim(), parent_id: todo.id,
        category_id: todo.category_id, due_date: todo.due_date })
      dispatch({ type: 'ADD_TODO', todo: created })
      setTitle('')
    } finally { setBusy(false) }
  })
  const toggle = safe(async id => {
    const result = await api.toggleTodo(id)
    dispatch({ type: 'TOGGLE_TODO', id, result })
  })
  const dirty = notes !== (todo.notes || '')
  const navigate = safe(async id => {
    if (dirty) await save()
    open(id)
  })
  return (
    <section className="todo-detail">
      <nav>
        <button onClick={() => navigate(null)}>← 목록</button>
        {parent && <button onClick={() => navigate(parent.id)}>상위 항목 · {parent.title}</button>}
      </nav>
      <div className="detail-heading">
        <input className="todo-checkbox" type="checkbox" aria-label="완료" checked={todo.is_completed} onChange={() => toggle(todo.id)} />
        <h1 style={{textDecoration: todo.is_completed ? 'line-through' : 'none'}}>{todo.title}</h1>
        <button className="btn btn-ghost" disabled={dirty || busy} onClick={() => dispatch({type:'OPEN_MODAL', modal:{todo}})}>편집</button>
      </div>
      <p className="detail-meta">{[todo.due_date || '날짜 없음', todo.start_time, todo.duration_minutes && todo.duration_minutes + '분',
        todo.category_name, ...todo.tags.map(t => '#' + t.name)].filter(Boolean).join(' · ')}</p>
      <label className="form-label" htmlFor="detail-notes">메모</label>
      <textarea id="detail-notes" className="form-input form-textarea" placeholder="메모를 작성하세요" value={notes}
        disabled={busy} onChange={e => setNotes(e.target.value)} />
      <button className="btn btn-primary" onClick={safe(save)} disabled={!dirty || busy}>메모 저장</button>
      <h2>하위 할 일 · {children.filter(t => t.is_completed).length}/{children.length}</h2>
      <form className="quick-add" onSubmit={add}>
        <input value={title} disabled={busy} onChange={e => setTitle(e.target.value)} placeholder="하위 할 일 입력" />
        <button className="btn btn-primary" disabled={busy || !title.trim()}>추가</button>
      </form>
      {children.map(t => <div className={'todo-item' + (t.is_completed ? ' is-completed' : '')} key={t.id}>
        <input className="todo-checkbox" type="checkbox" aria-label={t.title + ' 완료'} checked={t.is_completed} onChange={() => toggle(t.id)} />
        <button className="todo-title" onClick={() => navigate(t.id)}>{t.title}</button>
        <span className="meta-date">{t.due_date}</span>
      </div>)}
    </section>
  )
}
