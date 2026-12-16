import { createContext, useContext, useReducer, useCallback, useMemo } from 'react'
import { api, setDisplayedAccount } from '../api/client.js'
import { matches, withoutSubtree } from '../todos.js'
import dayjs from 'dayjs'

const AppContext = createContext(null)

const initialState = {
  user: null,
  todos: [],
  categories: [],
  tags: [],
  view: 'today',
  currentDate: dayjs().format('YYYY-MM-DD'),
  selectedCategoryId: null,
  searchQuery: '',
  modal: null, detailId: null, tagId: null, error: null,
  isLoading: true,
}

function reducer(state, action) {
  switch (action.type) {
    case 'INIT':
      return { ...state, ...action.payload, isLoading: false }
    case 'SET_TODOS':
      return { ...state, todos: action.todos }
    case 'ADD_TODO':
      return { ...state, todos: [...state.todos, action.todo] }
    case 'UPDATE_TODO':
      return { ...state, todos: state.todos.map(t => t.id === action.todo.id ? action.todo : t) }
    case 'DELETE_TODO': {
      const todos = withoutSubtree(state.todos, action.id)
      return { ...state, todos, detailId: todos.some(t => t.id === state.detailId) ? state.detailId : null }
    }
    case 'TOGGLE_TODO':
      return { ...state, todos: state.todos.map(t => t.id === action.id ? { ...t, ...action.result } : t) }
    case 'DETAIL':
      return { ...state, detailId: action.id }
    case 'FILTER_TAG':
      return { ...state, tagId: action.id }
    case 'ADD_CATEGORY':
      return { ...state, categories: [...state.categories, action.category] }
    case 'DELETE_CATEGORY':
      return { ...state, categories: state.categories.filter(c => c.id !== action.id),
        todos: state.todos.map(t => t.category_id === action.id ?
          { ...t, category_id: null, category_name: null, category_color: null } : t) }
    case 'ADD_TAG':
      return { ...state, tags: [...state.tags, action.tag] }
    case 'SET_VIEW':
      return { ...state, view: action.view, detailId: null, selectedCategoryId: null,
        currentDate: action.date ?? (action.view === 'today' ? dayjs().format('YYYY-MM-DD') : state.currentDate) }
    case 'SET_CATEGORY_VIEW':
      return { ...state, view: 'category', detailId: null, selectedCategoryId: action.id }
    case 'SET_DATE':
      return { ...state, currentDate: action.date }
    case 'SET_SEARCH':
      return { ...state, searchQuery: action.query }
    case 'OPEN_MODAL':
      return { ...state, modal: action.modal }
    case 'CLOSE_MODAL':
      return { ...state, modal: null }
    default:
      return state
  }
}

export function AppProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, initialState)

  const loadAll = useCallback(async () => {
    try {
      const user = await api.me()
      setDisplayedAccount(user.id)
      const [todos, categories, tags] = await Promise.all([
        api.getTodos(),
        api.getCategories(),
        api.getTags(),
      ])
      dispatch({ type: 'INIT', payload: { user, todos, categories, tags } })
    } catch (error) {
      dispatch({ type: 'INIT', payload: { error: error.status === 401 ? null : error.message } })
    }
  }, [])

  const refreshTodos = useCallback(async () => {
    const todos = await api.getTodos()
    dispatch({ type: 'SET_TODOS', todos })
  }, [])

  const visibleTodos = useMemo(() => state.todos.filter(t => matches(t, state.searchQuery, state.tagId)),
    [state.todos, state.searchQuery, state.tagId])

  return (
    <AppContext.Provider value={{ state, visibleTodos, dispatch, loadAll, refreshTodos }}>
      {children}
    </AppContext.Provider>
  )
}

export function useApp() {
  return useContext(AppContext)
}
