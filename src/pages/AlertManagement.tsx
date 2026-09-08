import { useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, Download, Eye, ChevronLeft, ChevronRight, Clock, CheckCircle, Calendar, X } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { timeAgo, formatDateTime, parseDate, nowAsStoredTimestamp, csvField } from '../utils'
import { motion, AnimatePresence } from 'framer-motion'
import { saveAlertToSheets } from '../services/googleSheetsService'

type QuickTab = 'all' | 'emergency' | 'device'

function getPaginationRange(currentPage: number, totalPages: number): (number | string)[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1)
  }

  if (currentPage <= 3) {
    return [1, 2, 3, 4, '...', totalPages]
  }

  if (currentPage >= totalPages - 2) {
    return [1, '...', totalPages - 3, totalPages - 2, totalPages - 1, totalPages]
  }

  return [1, '...', currentPage - 1, currentPage, currentPage + 1, '...', totalPages]
}

export default function AlertManagement() {
  const { state, dispatch, addToast } = useApp()
  const navigate = useNavigate()
  const [searchQuery, setSearchQuery] = useState('')
  const [quickTab, setQuickTab] = useState<QuickTab>('all')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [activeTab, setActiveTab] = useState<'active' | 'resolved'>('active')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const actor = state.settings.adminProfile?.name || state.settings.adminProfile?.email || 'ไม่ทราบผู้ใช้'

  // Quick-resolve directly from the row
  async function handleQuickResolve(alertId: string) {
    const alert = state.alerts.find(a => a.id === alertId)
    if (alert) {
      const systemNote = { text: 'ปิดงานและจัดการเรียบร้อยแล้ว', time: nowAsStoredTimestamp(), by: actor }
      const updatedAlert = { ...alert, status: 'จัดการแล้ว', statusClass: 'resolved', notes: [...alert.notes, systemNote] }
      // Save to Google Sheets
      await saveAlertToSheets(updatedAlert)
      dispatch({ type: 'ADD_ALERT_NOTE', payload: { alertId, text: systemNote.text, by: actor } })
    }
    dispatch({
      type: 'UPDATE_ALERT_STATUS',
      payload: { id: alertId, status: 'จัดการแล้ว', statusClass: 'resolved' },
    })
    addToast('ปิดงานและจัดการเรียบร้อยแล้ว', 'success')
  }

  // Acknowledge directly from the row
  async function handleAcknowledge(alertId: string) {
    const alert = state.alerts.find(a => a.id === alertId)
    if (alert) {
      const systemNote = { text: 'รับเรื่องและกำลังดำเนินการ', time: nowAsStoredTimestamp(), by: actor }
      const updatedAlert = { ...alert, status: 'กำลังดำเนินการ', statusClass: 'pending', notes: [...alert.notes, systemNote] }
      await saveAlertToSheets(updatedAlert)
      dispatch({ type: 'ADD_ALERT_NOTE', payload: { alertId, text: systemNote.text, by: actor } })
    }
    dispatch({
      type: 'UPDATE_ALERT_STATUS',
      payload: { id: alertId, status: 'กำลังดำเนินการ', statusClass: 'pending' },
    })
    addToast('รับเรื่องและกำลังดำเนินการ', 'info')
  }

  // Filter alerts
  const filtered = useMemo(() => {
    return state.alerts.filter(a => {
      // Active / resolved tab
      if (activeTab === 'active' && a.statusClass === 'resolved') return false
      if (activeTab === 'resolved' && a.statusClass !== 'resolved') return false

      // Quick tab filter
      if (quickTab === 'emergency') {
        if (a.category !== 'fall' && a.category !== 'sos') return false
      } else if (quickTab === 'device') {
        if (a.category !== 'device') return false
      }

      // Search
      if (searchQuery) {
        const q = searchQuery.toLowerCase()
        if (
          !a.patientName.toLowerCase().includes(q) &&
          !a.id.toLowerCase().includes(q) &&
          !a.type.toLowerCase().includes(q)
        )
          return false
      }

      // Date Filter (History Tab Only)
      if (activeTab === 'resolved') {
        const alertDate = parseDate(a.timestamp).getTime()
        if (startDate) {
          const start = parseDate(startDate).getTime()
          if (alertDate < start) return false
        }
        if (endDate) {
          // parseDate(endDate) is Bangkok midnight of that day — add just under 24h to
          // include the whole day without using setHours, which mutates in the viewer's
          // own local timezone and would drift from the Bangkok-based comparison above.
          const endOfDay = parseDate(endDate).getTime() + 24 * 60 * 60 * 1000 - 1
          if (alertDate > endOfDay) return false
        }
      }

      return true
    })
  }, [state.alerts, searchQuery, quickTab, activeTab, startDate, endDate])

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const paginated = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  function exportCSV() {
    const headers = ['ID,ชื่อผู้ป่วย,ประเภท,ความรุนแรง,สถานะ,เวลา']
    const rows = filtered.map(
      a =>
        [a.id, a.patientName, a.type, a.severity, a.status, formatDateTime(a.timestamp)]
          .map(csvField).join(',')
    )
    const csv = [...headers, ...rows].join('\n')
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `alerts_${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    URL.revokeObjectURL(url)
    addToast('ดาวน์โหลด CSV สำเร็จ', 'success')
  }

  const quickTabs: { id: QuickTab; label: string }[] = [
    { id: 'all', label: 'ทั้งหมด' },
    { id: 'emergency', label: 'ฉุกเฉิน / ล้ม' },
    { id: 'device', label: 'อุปกรณ์มีปัญหา' },
  ]

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-800 dark:text-gray-100">การจัดการการแจ้งเตือน</h1>
          <p className="text-gray-600 dark:text-gray-400">
            ระบบตรวจสอบความปลอดภัยแบบเรียลไทม์สำหรับ {state.patients.length} ผู้ใช้
          </p>
        </div>
        <button
          onClick={exportCSV}
          aria-label="ดาวน์โหลดรายงาน CSV"
          className="bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 rounded-xl flex items-center gap-2 text-sm font-semibold transition-colors shadow-sm"
        >
          <Download size={18} />
          ส่งออก CSV
        </button>
      </div>

      {/* Table Toolbar (Unified Search, Tabs, and Filters) */}
      <div className="flex flex-col space-y-4 mb-2">
        {/* Primary Navigation & Search */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-gray-200 dark:border-slate-700 pb-4">
          {/* Main Tabs */}
          <div className="flex gap-6">
            <button
              onClick={() => { setActiveTab('active'); setCurrentPage(1) }}
              className={`pb-4 -mb-4 text-base font-bold relative transition-colors ${activeTab === 'active'
                ? 'text-indigo-600 dark:text-indigo-400'
                : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                }`}
            >
              ต้องดำเนินการ
              <span className="ml-2 bg-rose-100 dark:bg-rose-900/30 text-rose-700 dark:text-rose-400 py-0.5 px-2.5 rounded-full text-xs">
                {state.alerts.filter(a => a.statusClass !== 'resolved').length}
              </span>
              {activeTab === 'active' && (
                <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-indigo-600 dark:bg-indigo-400 rounded-t-full" />
              )}
            </button>
            <button
              onClick={() => { setActiveTab('resolved'); setCurrentPage(1) }}
              className={`pb-4 -mb-4 text-base font-bold relative transition-colors ${activeTab === 'resolved'
                ? 'text-indigo-600 dark:text-indigo-400'
                : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                }`}
            >
              ประวัติ (จัดการแล้ว)
              {activeTab === 'resolved' && (
                <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-indigo-600 dark:bg-indigo-400 rounded-t-full" />
              )}
            </button>
          </div>

          {/* Search Box */}
          <div className="flex items-center gap-2 bg-white/70 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 w-full sm:w-72 shadow-sm focus-within:ring-2 focus-within:ring-indigo-500 transition-shadow">
            <Search size={16} className="text-slate-400 shrink-0" />
            <input
              type="text"
              placeholder="ค้นหาชื่อ, ID, ประเภท..."
              className="bg-transparent outline-none text-sm flex-1 text-slate-700 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500 min-w-0"
              value={searchQuery}
              onChange={e => {
                setSearchQuery(e.target.value)
                setCurrentPage(1)
              }}
              onKeyDown={e => {
                if (e.key === 'Escape') { setSearchQuery(''); setCurrentPage(1) }
              }}
            />
            {searchQuery && (
              <button
                onClick={() => { setSearchQuery(''); setCurrentPage(1) }}
                aria-label="ล้างการค้นหา"
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors shrink-0"
              >
                <X size={16} />
              </button>
            )}
          </div>
        </div>

        {/* Date Filter (Shown only in Resolved tab) */}
        {activeTab === 'resolved' && (
          <div className="flex flex-wrap items-center gap-3 pt-1 pb-1">
            <div className="flex items-center gap-2">
              <Calendar size={16} className="text-gray-500" />
              <span className="text-xs font-semibold text-gray-700 dark:text-gray-300">ตัวกรองวันที่:</span>
            </div>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="px-3 py-1.5 text-xs border rounded-xl dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300 outline-none focus:ring-1 focus:ring-indigo-500"
            />
            <span className="text-gray-500 text-xs">ถึง</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="px-3 py-1.5 text-xs border rounded-xl dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300 outline-none focus:ring-1 focus:ring-indigo-500"
            />
            {(startDate || endDate) && (
              <button
                onClick={() => { setStartDate(''); setEndDate(''); }}
                className="text-xs text-indigo-600 hover:text-indigo-800 font-semibold"
              >
                ล้างตัวกรองวันที่
              </button>
            )}
          </div>
        )}

        {/* Secondary Filters (Quick Tabs) */}
        <div className="flex items-center gap-3 pt-1 pb-2">
          <span className="text-sm font-medium text-gray-500 dark:text-gray-400 hidden sm:block">
            ตัวกรอง:
          </span>
          <div className="flex flex-wrap gap-2">
            {quickTabs.map(tab => (
              <button
                key={tab.id}
                onClick={() => { setQuickTab(tab.id); setCurrentPage(1) }}
                className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all border ${quickTab === tab.id
                  ? 'bg-slate-800 text-white border-slate-800 dark:bg-slate-200 dark:text-slate-900 dark:border-slate-200 shadow-sm'
                  : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-500 hover:bg-slate-50 dark:hover:bg-slate-700'
                  }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="glass-card rounded-2xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-50/80 dark:bg-slate-800/80 backdrop-blur-sm border-b border-white/50 dark:border-slate-700">
              <tr>
                <th className="text-left px-6 py-4 text-sm font-bold text-slate-700 dark:text-slate-300 tracking-wide">ชื่อผู้ใช้</th>
                <th className="text-left px-6 py-4 text-sm font-bold text-slate-700 dark:text-slate-300 tracking-wide">ประเภทการแจ้งเตือน</th>
                <th className="text-left px-6 py-4 text-sm font-bold text-slate-700 dark:text-slate-300 tracking-wide">ระดับความรุนแรง</th>
                <th className="text-left px-6 py-4 text-sm font-bold text-slate-700 dark:text-slate-300 tracking-wide">สถานะ</th>
                <th className="text-left px-6 py-4 text-sm font-bold text-slate-700 dark:text-slate-300 tracking-wide">เวลา</th>
                <th className="text-left px-6 py-4 text-sm font-bold text-slate-700 dark:text-slate-300 tracking-wide">การดำเนินการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/40 dark:divide-slate-700/50">
              {paginated.length > 0 ? (
                paginated.map(alert => (
                  <tr
                    key={alert.id}
                    className="hover:bg-indigo-50/30 dark:hover:bg-indigo-900/20 transition-colors"
                  >
                    <td className="px-6 py-4">
                      <div>
                        <p className="font-medium text-gray-800 dark:text-gray-100">{alert.patientName}</p>
                        <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">{formatDateTime(alert.timestamp)}</p>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-700 dark:text-gray-300">{alert.type}</td>
                    <td className="px-6 py-4">
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-medium ${alert.severityClass === 'critical'
                          ? 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400'
                          : alert.severityClass === 'warning'
                            ? 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-400'
                            : 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400'
                          }`}
                      >
                        {alert.severity}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-medium ${alert.statusClass === 'unresolved'
                          ? 'bg-red-50 dark:bg-red-900/40 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-800'
                          : alert.statusClass === 'resolved'
                            ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400'
                            : 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-400'
                          }`}
                      >
                        {alert.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-500 dark:text-gray-400">{timeAgo(alert.timestamp)}</td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        {/* Acknowledge — shown only for unresolved alerts */}
                        {alert.statusClass === 'unresolved' && (
                          <button
                            onClick={() => handleAcknowledge(alert.id)}
                            title="รับเรื่อง (Acknowledge)"
                            aria-label={`รับเรื่อง ${alert.id}`}
                            className="flex items-center gap-1.5 text-sm font-medium text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 hover:bg-amber-100 dark:hover:bg-amber-900/40 border border-amber-200 dark:border-amber-800/50 px-3 py-1.5 rounded-lg transition-colors"
                          >
                            <Clock size={15} />
                            รับเรื่อง
                          </button>
                        )}
                        {/* Quick resolve — shown only for pending alerts */}
                        {alert.statusClass === 'pending' && (
                          <button
                            onClick={() => handleQuickResolve(alert.id)}
                            title="ปิดงาน (Resolve)"
                            aria-label={`จัดการแจ้งเตือน ${alert.id}`}
                            className="flex items-center gap-1.5 text-sm font-medium text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/20 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 border border-emerald-200 dark:border-emerald-800/50 px-3 py-1.5 rounded-lg transition-colors"
                          >
                            <CheckCircle size={15} />
                            ปิดงาน
                          </button>
                        )}
                        {/* Detail page */}
                        <button
                          onClick={() => navigate(`/alerts/${alert.id}`)}
                          className="text-white text-sm font-medium flex items-center gap-1.5 bg-indigo-500 hover:bg-indigo-600 px-3 py-1.5 rounded-lg transition-colors shadow-sm"
                        >
                          <Eye size={16} />
                          รายละเอียด
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr key="empty-state">
                  <td colSpan={6} className="px-6 py-16 text-center">
                    <div className="flex flex-col items-center gap-3">
                      <div className="w-14 h-14 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                        <CheckCircle size={28} className="text-slate-400 dark:text-slate-500" />
                      </div>
                      <p className="font-semibold text-slate-600 dark:text-slate-300">ไม่พบการแจ้งเตือน</p>
                      <p className="text-sm text-slate-400 dark:text-slate-500">ลองเปลี่ยนตัวกรองหรือคำค้นหา</p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-6 py-4 border-t border-gray-100 dark:border-slate-700 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-sm text-gray-600 dark:text-gray-400">
            <span>
              แสดง {filtered.length === 0 ? 0 : (currentPage - 1) * pageSize + 1}-
              {Math.min(currentPage * pageSize, filtered.length)} จากทั้งหมด {filtered.length} รายการ
            </span>
            <div className="flex items-center gap-1.5 ml-1 sm:ml-2">
              <span className="text-xs text-gray-400">| ต่อหน้า:</span>
              <select
                value={pageSize}
                onChange={e => {
                  setPageSize(Number(e.target.value))
                  setCurrentPage(1)
                }}
                className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-700 dark:text-slate-300 outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
              >
                <option value={5}>5</option>
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap justify-center">
            <button
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-slate-700 text-gray-700 dark:text-gray-300 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
              aria-label="หน้าก่อนหน้า"
            >
              <ChevronLeft size={18} />
            </button>

            {getPaginationRange(currentPage, totalPages).map((page, idx) => {
              if (page === '...') {
                return (
                  <span
                    key={`ellipsis-${idx}`}
                    className="w-8 text-center text-gray-400 dark:text-gray-500 select-none text-sm font-semibold"
                  >
                    ...
                  </span>
                )
              }
              const pageNum = Number(page)
              return (
                <button
                  key={pageNum}
                  onClick={() => setCurrentPage(pageNum)}
                  className={`min-w-[36px] h-9 px-2.5 rounded-lg text-sm font-medium transition-all ${
                    pageNum === currentPage
                      ? 'bg-indigo-600 text-white shadow-sm font-semibold'
                      : 'bg-gray-100 dark:bg-slate-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-slate-600'
                  }`}
                >
                  {pageNum}
                </button>
              )
            })}

            <button
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-slate-700 text-gray-700 dark:text-gray-300 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
              aria-label="หน้าถัดไป"
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
