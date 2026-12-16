import { useState, useEffect } from 'react'
import { useApp } from '../context/AppContext.jsx'
import { api, safe } from '../api/client.js'

const QUADRANT_LABELS = {
  1: { label: '🔴 Do — 긴급+중요', cls: 'q1' },
  2: { label: '🔵 Schedule — 중요', cls: 'q2' },
  3: { label: '🟠 Delegate — 긴급', cls: 'q3' },
  4: { label: '🟢 Eliminate — 나중', cls: 'q4' },
}

const EMPTY_FORM = {
  title: '', notes: '', due_date: '', start_time: '', duration_minutes: '',
  is_dateless: false, category_id: '', eisenhower_quadrant: null,
  tag_ids: [], repeat: '', repeat_interval: 1, repeat_end_date: '', recurrence_scope: 'this',
}

export default function TodoModal() {
  const { state, dispatch, refreshTodos } = useApp()
  const editing = state.modal?.todo ?? null
  const parentId = state.modal?.parentId ?? null
  const defaultCategoryId = state.modal?.defaultCategoryId ?? null
  const defaultDate = state.modal?.defaultDate !== undefined ? state.modal.defaultDate :
    ['today', 'week', 'month'].includes(state.view) ? state.currentDate : null

  const [form, setForm] = useState(EMPTY_FORM)
  const [creatingTag, setCreatingTag] = useState(false)
  const [addingTag, setAddingTag] = useState(false)
  const [newTagName, setNewTagName] = useState('')
  const [newTagColor, setNewTagColor] = useState('#6366f1')
  const [saving, setSaving] = useState(false)

  // Reset form every time the modal object changes (new open)
  useEffect(() => {
    if (!state.modal) return
    if (editing) {
      setForm({
        title: editing.title || '',
        notes: editing.notes || '',
        due_date: editing.due_date || '',
        start_time: editing.start_time || '',
        duration_minutes: editing.duration_minutes || '',
        is_dateless: Boolean(editing.is_dateless),
        category_id: editing.category_id ? String(editing.category_id) : '',
        eisenhower_quadrant: editing.eisenhower_quadrant || null,
        tag_ids: (editing.tags || []).map(t => t.id),
        repeat: '', repeat_interval: 1, repeat_end_date: '', recurrence_scope: 'this',
      })
    } else {
      setForm({
        ...EMPTY_FORM,
        is_dateless: !defaultDate,
        due_date: defaultDate || '',
        category_id: defaultCategoryId ? String(defaultCategoryId) : '',
        eisenhower_quadrant: state.modal?.defaultQuadrant ?? null,
      })
    }
    setAddingTag(false)
    setNewTagName('')
  }, [state.modal])

  const set = (key, val) => setForm(f => ({ ...f, [key]: val }))
  const toggleTag = (id) => setForm(f => ({
    ...f,
    tag_ids: f.tag_ids.includes(id) ? f.tag_ids.filter(x => x !== id) : [...f.tag_ids, id]
  }))

  const handleAddTag = safe(async () => {
    if (creatingTag || !newTagName.trim()) return
    setCreatingTag(true)
    try {
      const tag = await api.createTag({ name: newTagName.trim(), color: newTagColor })
      dispatch({ type: 'ADD_TAG', tag })
      setForm(f => ({ ...f, tag_ids: [...f.tag_ids, tag.id] }))
      setNewTagName('')
      setAddingTag(false)
    } finally { setCreatingTag(false) }
  })

  const handleSubmit = safe(async (e) => {
    e.preventDefault()
    if (saving || creatingTag || !form.title.trim()) return
    setSaving(true)
    try {
      const payload = {
        title: form.title.trim(),
        notes: form.notes || null,
        due_date: form.is_dateless ? null : (form.due_date || null),
        start_time: form.is_dateless ? null : form.start_time || null,
        duration_minutes: form.duration_minutes ? Number(form.duration_minutes) : null,
        is_dateless: form.is_dateless,
        category_id: form.category_id ? Number(form.category_id) : null,
        eisenhower_quadrant: form.eisenhower_quadrant,
        tag_ids: form.tag_ids,
      }
      if (!editing) payload.parent_id = parentId
      if (form.repeat && !editing && !form.is_dateless) {
        payload.recurrence = {
          frequency: form.repeat,
          interval_count: Number(form.repeat_interval) || 1,
          end_date: form.repeat_end_date || null,
        }
      }
      if (editing) {
        // An edit to a series must not replace unrelated per-occurrence overrides.
        if (editing.recurrence_rule_id && form.recurrence_scope !== 'this') {
          for (const field of Object.keys(payload)) {
            const previous = field === 'tag_ids' ? editing.tags.map(t => t.id) : editing[field]
            if (JSON.stringify(payload[field]) === JSON.stringify(previous)) delete payload[field]
          }
        }
        payload.recurrence_scope = form.recurrence_scope
        const updated = await api.updateTodo(editing.id, payload)
        dispatch({ type: 'UPDATE_TODO', todo: updated })
        if (form.recurrence_scope !== 'this') await refreshTodos()
      } else {
        const created = await api.createTodo(payload)
        if (parentId && state.todos.find(t => t.id === parentId)?.is_collapsed) {
          const parent = await api.updateTodo(parentId, { is_collapsed: false })
          dispatch({ type: 'UPDATE_TODO', todo: parent })
        }
        if (payload.recurrence) {
          await refreshTodos()
        } else {
          dispatch({ type: 'ADD_TODO', todo: created })
        }
      }
      const date = form.is_dateless ? null : form.due_date
      if (!parentId && (!editing || editing.due_date !== date)) {
        if (state.view === 'dateless' && date) dispatch({ type:'SET_VIEW', view:'today', date })
        else if (['today','week','month'].includes(state.view) && !date) dispatch({ type:'SET_VIEW', view:'dateless' })
        else if (['today','week','month'].includes(state.view) && date) dispatch({ type: 'SET_DATE', date })
      }
      dispatch({ type: 'CLOSE_MODAL' })
    } finally {
      setSaving(false)
    }
  })

  const handleDelete = safe(async () => {
    if (!editing || !confirm(state.todos.some(t => t.parent_id === editing.id)
      ? '하위 할 일까지 모두 삭제할까요?' : '이 항목을 삭제할까요?')) return
    await api.deleteTodo(editing.id)
    dispatch({ type: 'DELETE_TODO', id: editing.id })
    dispatch({ type: 'CLOSE_MODAL' })
  })

  return (
    <div className="modal-overlay" onClick={() => !saving && dispatch({ type: 'CLOSE_MODAL' })}>
      <div className="modal-box" onClick={e => e.stopPropagation()}>
        <h2 className="modal-title">{editing ? '할 일 편집' : (parentId ? '하위 할 일 추가' : '할 일 추가')}</h2>
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">제목 *</label>
            <input className="form-input" value={form.title} onChange={e => set('title', e.target.value)}
              placeholder="할 일 제목" autoFocus required />
          </div>

          <div className="form-group">
            <label className="form-label">메모</label>
            <textarea className="form-input form-textarea" value={form.notes}
              onChange={e => set('notes', e.target.value)} placeholder="세부 내용..." />
          </div>

          <div className="form-group">
            <div className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              날짜
              <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontWeight: 400, textTransform: 'none', letterSpacing: 0 }}>
                <input type="checkbox" checked={form.is_dateless} onChange={e => {
                  const checked = e.target.checked
                  setForm(f => ({ ...f, is_dateless: checked, due_date: f.due_date || state.currentDate }))
                }} />
                날짜 없음 (TODO)
              </label>
            </div>
            {!form.is_dateless && (
              <div className="form-row">
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <input type="date" required aria-label="날짜" className="form-input" value={form.due_date}
                    min="1000-01-01" max="9999-12-31"
                    onChange={e => set('due_date', e.target.value)} />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <input type="time" className="form-input" value={form.start_time}
                    onChange={e => set('start_time', e.target.value)} />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <input type="number" className="form-input" value={form.duration_minutes}
                    onChange={e => set('duration_minutes', e.target.value)}
                    placeholder="소요(분)" min="1" />
                </div>
              </div>
            )}
          </div>

          {!editing && !form.is_dateless && (
            <div className="form-group">
              <label className="form-label">반복</label>
              <div className="form-row">
                <select className="form-input" value={form.repeat} onChange={e => set('repeat', e.target.value)}>
                  <option value="">반복 없음</option>
                  <option value="daily">매일</option>
                  <option value="weekly">매주</option>
                  <option value="monthly">매월</option>
                  <option value="yearly">매년</option>
                </select>
                {form.repeat && (
                  <>
                    <input type="number" className="form-input" value={form.repeat_interval} min="1" max="9999" required
                      onChange={e => set('repeat_interval', e.target.value)} placeholder="간격" style={{ width: 70 }} />
                    <input type="date" className="form-input" value={form.repeat_end_date}
                      min={form.due_date || '1000-01-01'} max="9999-12-31"
                      onChange={e => set('repeat_end_date', e.target.value)} placeholder="종료일" />
                  </>
                )}
              </div>
              {form.repeat && <small>종료일이 없으면 90회, 지정하면 최대 1,000회까지 생성합니다.</small>}
            </div>
          )}

          {editing?.recurrence_rule_id && (
            <div className="form-group">
              <label className="form-label">수정 범위</label>
              <select className="form-input" value={form.recurrence_scope}
                onChange={e => set('recurrence_scope', e.target.value)}>
                <option value="this">이 항목만</option>
                <option value="future">선택한 날짜부터 이후 전체</option>
                <option value="all">모든 반복 항목</option>
              </select>
            </div>
          )}

          <div className="form-group">
            <label className="form-label">카테고리</label>
            <select className="form-input" value={form.category_id}
              onChange={e => set('category_id', e.target.value)}>
              <option value="">없음</option>
              {state.categories.map(c => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label" style={{ display: 'flex', justifyContent: 'space-between' }}>
              태그
              <button type="button" onClick={() => setAddingTag(v => !v)}
                style={{ fontSize: 12, color: 'var(--accent)', fontWeight: 500 }}>+ 새 태그</button>
            </label>
            {addingTag && (
              <div className="form-row" style={{ marginBottom: 8 }}>
                <input className="form-input" placeholder="태그 이름" value={newTagName}
                  onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); handleAddTag() } }}
                  onChange={e => setNewTagName(e.target.value)} />
                <input type="color" value={newTagColor} onChange={e => setNewTagColor(e.target.value)}
                  style={{ width: 36, border: 'none', background: 'none', cursor: 'pointer', padding: 0 }} />
                <button type="button" className="btn btn-primary" onClick={handleAddTag}
                  style={{ padding: '7px 12px', fontSize: 12 }}>추가</button>
              </div>
            )}
            <div className="tags-selector">
              {state.tags.map(t => (
                <span key={t.id}
                  className={`tag-chip ${form.tag_ids.includes(t.id) ? 'selected' : ''}`}
                  style={{ background: t.color + '22', color: t.color }}
                  onClick={() => toggleTag(t.id)}>
                  {t.name}
                </span>
              ))}
              {state.tags.length === 0 && <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>태그 없음 — 위에서 추가하세요</span>}
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">아이젠하워 매트릭스</label>
            <div className="quadrant-grid">
              {Object.entries(QUADRANT_LABELS).map(([q, { label, cls }]) => (
                <button key={q} type="button"
                  className={`quadrant-btn ${cls} ${form.eisenhower_quadrant === Number(q) ? 'selected' : ''}`}
                  onClick={() => set('eisenhower_quadrant', form.eisenhower_quadrant === Number(q) ? null : Number(q))}>
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="form-actions">
            {editing && (
              <button type="button" className="btn btn-danger" disabled={saving} onClick={handleDelete}>삭제</button>
            )}
            <button type="button" className="btn btn-ghost" disabled={saving} onClick={() => dispatch({ type: 'CLOSE_MODAL' })}>취소</button>
            <button type="submit" className="btn btn-primary" disabled={saving || creatingTag}>
              {saving ? '저장 중...' : '저장'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
