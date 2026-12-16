export function matches(todo, search, tagId) {
  if (tagId && !todo.tags.some(tag => tag.id === tagId)) return false
  const keyword = search.trim().toLowerCase()
  return !keyword || [todo.title, todo.notes, ...todo.tags.map(t => t.name)]
    .some(value => value?.toLowerCase().includes(keyword))
}

export function compareTodos(a, b, byTime = false) {
  return Number(a.is_completed) - Number(b.is_completed) ||
    (byTime && (a.start_time || '').localeCompare(b.start_time || '')) ||
    a.position - b.position || a.id - b.id
}

export function withoutSubtree(todos, root) {
  const children = new Map()
  for (const t of todos) {
    if (!children.has(t.parent_id)) children.set(t.parent_id, [])
    children.get(t.parent_id).push(t.id)
  }
  const removed = new Set([root])
  for (const id of removed) for (const child of children.get(id) || []) removed.add(child)
  return todos.filter(t => !removed.has(t.id))
}

export function visibleRows(todos, byTime, searching) {
  const ids = new Set(todos.map(t => t.id))
  const groups = new Map()
  for (const t of [...todos].sort((a,b) => compareTodos(a,b,byTime))) {
    // A matching child must remain accessible if its parent is hidden by a filter.
    const parent = ids.has(t.parent_id) ? t.parent_id : null
    if (!groups.has(parent)) groups.set(parent, [])
    groups.get(parent).push(t)
  }
  const stack = (groups.get(null) || []).map(todo => ({todo, depth: 0})).reverse()
  const rows = []
  while (stack.length) {
    const {todo, depth} = stack.pop()
    const children = groups.get(todo.id) || []
    const expanded = searching || !todo.is_collapsed
    rows.push({ todo, depth, expanded, hasChildren: children.length > 0 })
    if (expanded) for (const child of [...children].reverse()) stack.push({todo: child, depth: depth+1})
  }
  return rows
}
