let displayedAccount = null

export function setDisplayedAccount(id) {
  displayedAccount = id
}

async function request(method, path, body) {
  const headers = body != null ? { 'Content-Type': 'application/json' } : {}
  if (displayedAccount && path !== '/auth/me') headers['X-Todo-Account'] = displayedAccount
  const res = await fetch('/api' + path, {
    method,
    headers,
    body: body != null ? JSON.stringify(body) : undefined,
    credentials: 'include'
  })
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    const error = new Error(data.error || '서버에 연결할 수 없습니다.')
    error.status = res.status
    if (res.status === 409 || (res.status === 401 && !path.startsWith('/auth/'))) {
      error.reloading = true
      window.location.reload()
    }
    throw error
  }
  return res.json()
}

export function safe(action) {
  return async (...args) => {
    try { return await action(...args) }
    catch (err) { if (!err.reloading) window.alert(err.message || '요청에 실패했습니다.') }
  }
}

export const api = {
  emailLogin: data => request('POST', '/auth/email', data),
  // Auth
  me: () => request('GET', '/auth/me'),
  logout: () => request('POST', '/auth/logout'),

  // Todos
  getTodos: (params = {}) => {
    const q = new URLSearchParams(
      Object.fromEntries(Object.entries(params).filter(([, v]) => v != null))
    ).toString()
    return request('GET', '/todos' + (q ? '?' + q : ''))
  },
  createTodo: (data) => request('POST', '/todos', data),
  updateTodo: (id, data) => request('PUT', `/todos/${id}`, data),
  deleteTodo: (id) => request('DELETE', `/todos/${id}`),
  toggleTodo: (id) => request('PATCH', `/todos/${id}/toggle`),
  reorderTodos: (items) => request('PATCH', '/todos/reorder', { items }),

  // Categories
  getCategories: () => request('GET', '/categories'),
  createCategory: (data) => request('POST', '/categories', data),
  updateCategory: (id, data) => request('PUT', `/categories/${id}`, data),
  deleteCategory: (id) => request('DELETE', `/categories/${id}`),

  // Tags
  getTags: () => request('GET', '/tags'),
  createTag: (data) => request('POST', '/tags', data),
  updateTag: (id, data) => request('PUT', `/tags/${id}`, data),
  deleteTag: (id) => request('DELETE', `/tags/${id}`),
}
