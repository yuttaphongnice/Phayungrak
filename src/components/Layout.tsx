import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Phone, User, Menu, X, Users, Bell, Settings, LogOut, ChevronDown, Sun, Moon, ShieldCheck } from 'lucide-react'
import { useState, useRef, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useApp } from '../context/AppContext'
import Modal from './Modal'
import Tooltip from './Tooltip'

const navItems = [
  { path: '/', label: 'ผู้ใช้ทั้งหมด', icon: Users },
  { path: '/alerts', label: 'การแจ้งเตือน', icon: Bell },
  { path: '/settings', label: 'ตั้งค่า', icon: Settings },
]

export default function Layout({ children }: { children: React.ReactNode }) {
  const location = useLocation()
  const navigate = useNavigate()
  const { state, dispatch, addToast } = useApp()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const [dismissedAlertIds, setDismissedAlertIds] = useState<Set<string>>(new Set())
  const userMenuRef = useRef<HTMLDivElement>(null)

  // Close dropdowns on outside click
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) setUserMenuOpen(false)
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setUserMenuOpen(false)
        setSidebarOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClick)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClick)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [])


  const selectedPatient = state.patients.find(p => p.id === state.selectedPatientId)
  const criticalAlerts = state.alerts.filter(a => a.severityClass === 'critical' && a.statusClass !== 'resolved')

  // Clear dismissed state on every route change — banner re-appears on each new page
  useEffect(() => {
    setDismissedAlertIds(new Set())
  }, [location.pathname])

  // Remove from dismissed set if an alert was resolved externally
  useEffect(() => {
    setDismissedAlertIds(prev => {
      const resolvedIds = new Set(
        state.alerts
          .filter(a => a.statusClass === 'resolved')
          .map(a => a.id)
      )
      const next = new Set(prev)
      resolvedIds.forEach(id => next.delete(id))
      return next
    })
  }, [state.alerts])

  // Critical alerts that are visible (not dismissed yet)
  const visibleCriticalAlerts = criticalAlerts.filter(a => !dismissedAlertIds.has(a.id))

  const dismissBanner = useCallback(() => {
    setDismissedAlertIds(prev => {
      const next = new Set(prev)
      criticalAlerts.forEach(a => next.add(a.id))
      return next
    })
  }, [criticalAlerts])

  return (
    <div className="min-h-screen bg-transparent font-sans">
      {/* Global Critical Alert Banner — hidden on /alerts pages (user is already reviewing) */}
      <AnimatePresence>
        {visibleCriticalAlerts.length > 0 && !location.pathname.startsWith('/alerts') && (
          <motion.div
            initial={{ opacity: 0, y: -50, x: '-50%', scale: 0.95 }}
            animate={{ opacity: 1, y: 0, x: '-50%', scale: 1 }}
            exit={{ opacity: 0, y: -40, x: '-50%', scale: 0.95 }}
            transition={{ type: "spring", stiffness: 300, damping: 25 }}
            className="fixed top-20 lg:top-6 left-1/2 z-50 w-[90%] max-w-lg bg-red-600/95 backdrop-blur-md text-white px-4 py-3 rounded-2xl shadow-2xl shadow-red-500/50 border border-red-400/50 flex items-center gap-3"
          >
            <div className="w-10 h-10 bg-white/20 rounded-full flex items-center justify-center animate-pulse shrink-0">
              <Bell size={24} className="text-white" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-bold text-sm sm:text-base truncate tracking-wide">แจ้งเตือนวิกฤตฉุกเฉิน ({visibleCriticalAlerts.length} รายการ)</p>
              <p className="text-xs sm:text-sm text-red-100 truncate">
                {visibleCriticalAlerts[0].patientName} — {visibleCriticalAlerts[0].type}
              </p>
            </div>
            <button
              onClick={() => {
                dismissBanner()
                navigate(visibleCriticalAlerts.length === 1 ? `/alerts/${visibleCriticalAlerts[0].id}` : '/alerts')
              }}
              className="bg-white text-red-600 px-4 py-2 rounded-xl text-sm font-bold hover:bg-red-50 transition-colors shadow-sm shrink-0"
            >
              ตรวจสอบด่วน
            </button>
            <button
              onClick={dismissBanner}
              className="w-7 h-7 bg-white/20 hover:bg-white/30 rounded-full flex items-center justify-center transition-colors shrink-0"
              title="ปิดการแจ้งเตือนชั่วคราว"
              aria-label="ปิดการแจ้งเตือนชั่วคราว"
            >
              <X size={14} className="text-white" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
      {/* Mobile Menu Button - Floating */}
      <button
        onClick={() => setSidebarOpen(true)}
        className="lg:hidden fixed top-4 left-4 z-30 p-2.5 bg-white/90 dark:bg-slate-800/90 backdrop-blur-md rounded-xl shadow-md border border-gray-200 dark:border-slate-700 text-gray-700 dark:text-gray-300 transition-colors hover:bg-gray-50 dark:hover:bg-slate-700"
        aria-label="เปิดเมนู"
      >
        <Menu size={20} />
      </button>

      {/* Sidebar */}
      <aside className={`fixed left-0 top-0 bottom-0 w-64 glass-panel border-r border-white/40 dark:border-slate-800/50 transform transition-transform duration-300 z-50 flex flex-col ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0`}>
        {/* Logo Area */}
        <div className="p-4 border-b border-gray-100/50 dark:border-slate-800/50 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center shadow-sm overflow-hidden transform hover:scale-105 transition-transform duration-300 bg-white dark:bg-slate-800 border border-gray-100 dark:border-slate-700">
              <img src="/logo.png" alt="Logo" className="w-full h-full object-cover" onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; (e.currentTarget.nextElementSibling as HTMLElement).style.display = 'flex'; }} />
              <div className="hidden w-full h-full bg-indigo-600 items-center justify-center">
                <span className="text-white font-bold text-lg">พ</span>
              </div>
            </div>
            <div>
              <h1 className="text-xl font-bold text-gray-800 dark:text-gray-100 tracking-tight">พยุงรัก</h1>
              <p className="text-[10px] text-gray-500 dark:text-gray-400 tracking-widest uppercase">Phayung Rak</p>
            </div>
          </Link>
          {/* Close button on mobile */}
          <button onClick={() => setSidebarOpen(false)} className="lg:hidden p-2 text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-800 rounded-xl">
            <X size={20} />
          </button>
        </div>

        <nav className="p-4 space-y-1.5 flex-1 overflow-y-auto">
          {navItems.map(item => {
            const Icon = item.icon
            const isActive = item.path === '/'
              ? location.pathname === '/' || location.pathname.startsWith('/patients')
              : location.pathname.startsWith(item.path)
            return (
              <Link
                key={item.path}
                to={item.path}
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-300 group ${isActive
                  ? 'bg-indigo-50 dark:bg-indigo-900/20 text-indigo-700 dark:text-indigo-400 font-semibold shadow-[inset_0px_2px_4px_rgba(0,0,0,0.02)]'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/80 font-medium'
                  } ${item.path === '/alerts' && criticalAlerts.length > 0 && !isActive ? 'bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400' : ''}`}
              >
                <Icon size={20} className={`${isActive ? 'text-indigo-600 dark:text-indigo-400' : 'group-hover:text-indigo-500 dark:group-hover:text-indigo-400'} transition-colors ${item.path === '/alerts' && criticalAlerts.length > 0 ? 'text-red-500 dark:text-red-400 animate-pulse' : ''}`} />
                <span className={`text-sm ${item.path === '/alerts' && criticalAlerts.length > 0 && !isActive ? 'text-red-600 dark:text-red-400 font-bold' : ''}`}>{item.label}</span>
                {item.path === '/alerts' && (
                  <span className={`ml-auto text-white text-[10px] font-bold rounded-full w-5 h-5 flex items-center justify-center ${criticalAlerts.length > 0 ? 'bg-red-600 animate-bounce' : 'bg-red-500'}`}>
                    {state.alerts.filter(a => a.statusClass !== 'resolved').length}
                  </span>
                )}
              </Link>
            )
          })}

          {/* Admin Panel — superadmin or admin */}
          {['superadmin', 'admin', 'ผู้ดูแลระบบ'].includes((state.settings.adminProfile?.role || '').toLowerCase().trim()) && (
            <Link
              to="/admin"
              onClick={() => setSidebarOpen(false)}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-300 group ${
                location.pathname.startsWith('/admin')
                  ? 'bg-purple-50 dark:bg-purple-900/20 text-purple-700 dark:text-purple-400 font-semibold'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/80 font-medium'
              }`}
            >
              <ShieldCheck size={20} className={`transition-colors ${
                location.pathname.startsWith('/admin')
                  ? 'text-purple-600 dark:text-purple-400'
                  : 'group-hover:text-purple-500 dark:group-hover:text-purple-400'
              }`} />
              <span className="text-sm">Admin Panel</span>
            </Link>
          )}
        </nav>

        {/* User Menu at Bottom Left */}
        <div className="relative p-4 border-t border-gray-100/50 dark:border-slate-800/50" ref={userMenuRef}>
          <AnimatePresence>
            {userMenuOpen && (
              <motion.div
                initial={{ opacity: 0, y: 10, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 10, scale: 0.95 }}
                className="absolute bottom-[calc(100%-8px)] left-4 right-4 mb-2 bg-white dark:bg-slate-800 border border-gray-100 dark:border-slate-700 rounded-2xl shadow-[0_10px_40px_rgb(0,0,0,0.1)] py-2 z-50 overflow-hidden origin-bottom"
              >
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    const newTheme = state.settings.theme === 'light' ? 'dark' : 'light'
                    dispatch({ type: 'UPDATE_SETTINGS', payload: { ...state.settings, theme: newTheme } })
                  }}
                  className="w-full flex items-center justify-between px-4 py-3 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-slate-700/50 transition-colors"
                >
                  <div className="flex items-center gap-3 font-medium">
                    {state.settings.theme === 'light' ? <Sun size={16} className="text-orange-500" /> : <Moon size={16} className="text-slate-300" />}
                    ธีมระบบ
                  </div>
                  <div className={`relative w-8 h-4 rounded-full transition-colors ${state.settings.theme === 'dark' ? 'bg-indigo-500' : 'bg-gray-300'}`}>
                    <div className={`absolute left-0.5 top-0.5 w-3 h-3 bg-white rounded-full shadow-sm transition-transform duration-300 ${state.settings.theme === 'dark' ? 'translate-x-4' : 'translate-x-0'}`}></div>
                  </div>
                </button>
                <button
                  onClick={() => { navigate('/settings'); setUserMenuOpen(false); setSidebarOpen(false) }}
                  className="w-full flex items-center gap-3 px-4 py-3 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-slate-700/50 transition-colors"
                >
                  <Settings size={16} className="text-gray-500" /> ตั้งค่า
                </button>
                <div className="mx-4 my-1 border-t border-gray-100 dark:border-slate-700/50"></div>
                <button
                  onClick={() => {
                    dispatch({ type: 'LOGOUT' })
                    setUserMenuOpen(false)
                  }}
                  className="w-full flex items-center gap-3 px-4 py-3 text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                >
                  <LogOut size={16} /> ออกจากระบบ
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          <button
            onClick={() => setUserMenuOpen(!userMenuOpen)}
            className="w-full flex items-center justify-between p-2 hover:bg-gray-50 dark:hover:bg-slate-800/80 rounded-xl transition-colors text-left border border-transparent hover:border-gray-200 dark:hover:border-slate-700"
            aria-expanded={userMenuOpen}
            aria-haspopup="true"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 bg-indigo-100 dark:bg-indigo-900/40 rounded-full flex items-center justify-center shadow-[inset_0px_2px_4px_rgba(0,0,0,0.04)] text-indigo-600 dark:text-indigo-400">
                <User size={14} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-gray-700 dark:text-gray-200 truncate">
                  {state.settings.adminProfile?.name || state.settings.adminProfile?.email?.split('@')[0] || 'ผู้ใช้ระบบ'}
                </p>
                <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{state.settings.adminProfile?.email}</p>
              </div>
            </div>
            <ChevronDown size={14} className={`text-gray-400 transition-transform ${userMenuOpen ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="pt-20 lg:pt-0 lg:pl-[17rem] min-h-screen transition-all duration-300">
        <div className="p-4 sm:p-6 md:p-8 2xl:p-10 max-w-screen-2xl mx-auto">
          {children}
        </div>
      </main>

      {/* Overlay for mobile */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-40 lg:hidden transition-opacity"
          onClick={() => setSidebarOpen(false)}
        />
      )}
    </div>
  )
}
