import TodoDetail from './TodoDetail.jsx'
import Sidebar from './Sidebar.jsx'
import Header from './Header.jsx'
import TodoModal from './TodoModal.jsx'
import TodayView from './views/TodayView.jsx'
import WeekView from './views/WeekView.jsx'
import MonthView from './views/MonthView.jsx'
import DatelessView from './views/DatelessView.jsx'
import MatrixView from './views/MatrixView.jsx'
import { useApp } from '../context/AppContext.jsx'

export default function Layout() {
  const { state } = useApp()
  const detail = state.todos.find(t => t.id === state.detailId)
  const v = detail ? 'detail' : state.view

  return (
    <div className="app-layout">
      <Sidebar />
      <div className="main-area">
        <Header />
        <div className="view-container">
          {detail && <TodoDetail key={detail.id + ':' + detail.updated_at} todo={detail} />}
          {v === 'today'    && <TodayView />}
          {v === 'week'     && <WeekView />}
          {v === 'month'    && <MonthView />}
          {v === 'dateless' && <DatelessView />}
          {v === 'matrix'   && <MatrixView />}
          {v === 'category' && <TodayView />}
        </div>
      </div>
      {state.modal !== null && <TodoModal />}
    </div>
  )
}
