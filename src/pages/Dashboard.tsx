import { useState, useEffect, useMemo } from 'react'
import { useNavigate, useParams, useLocation, Link } from 'react-router-dom'
import {
  Activity, Thermometer, MapPin, Clock, Phone, Heart,
  ShieldCheck, ShieldAlert, ArrowLeft, Info, User,
  Stethoscope, AlertCircle, Pill, FileText, ChevronRight, ChevronLeft, ExternalLink
} from 'lucide-react'
import Modal from '../components/Modal'
import { motion } from 'framer-motion'
import HeartRateChart from '../components/HeartRateChart'
import TemperatureChart from '../components/TemperatureChart'
import { usePatientHealth, useApp } from '../context/AppContext'
import { calculateHealthScore, timeAgo, formatDateTime, getPatientOnlineStatus } from '../utils'
import type { TimeRange, HeartRateEntry, TemperatureEntry } from '../types'
import Skeleton from '../components/Skeleton'
import PatientEditModal from '../components/PatientEditModal'
import MedicalInfoModal from '../components/MedicalInfoModal'

type ActiveTab = 'vitals' | 'alerts' | 'medical'

// ── small reusable section label ──────────────────────────────────
function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 px-1 mb-1">
      {children}
    </p>
  )
}

export default function Dashboard() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { state, dispatch } = useApp()
  const patient = state.patients.find(p => p.id === id)
  const health = usePatientHealth(patient?.id || '')
  const statusInfo = useMemo(() => patient ? getPatientOnlineStatus(patient) : null, [patient])

  useEffect(() => {
    if (patient && state.selectedPatientId !== patient.id) {
      dispatch({ type: 'SELECT_PATIENT', payload: patient.id })
    }
  }, [patient, state.selectedPatientId, dispatch])

  const [hrRange, setHrRange] = useState('24h')
  const [tempRange, setTempRange] = useState('24h')
  const isLoading = false
  const [editModalOpen, setEditModalOpen] = useState(false)
  const [medicalModalOpen, setMedicalModalOpen] = useState(false)
  const [isScoreInfoOpen, setIsScoreInfoOpen] = useState(false)

  const location = useLocation()
  const [activeTab, setActiveTab] = useState<ActiveTab>(() => {
    const params = new URLSearchParams(location.search)
    const tabParam = params.get('tab')
    if (tabParam === 'alerts' || tabParam === 'medical' || tabParam === 'vitals') return tabParam as ActiveTab
    return 'vitals'
  })

  // ── Alerts Tab Lightweight Pagination & Filter ──
  const [alertStatusFilter, setAlertStatusFilter] = useState<'all' | 'unresolved' | 'resolved'>('all')
  const [alertPage, setAlertPage] = useState(1)
  const ALERTS_PER_PAGE = 5

  const patientAlerts = useMemo(() => {
    if (!patient) return []
    return state.alerts
      .filter(a => a.patientId === patient.id)
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
  }, [state.alerts, patient?.id])

  const unresolvedCount = useMemo(() => {
    return patientAlerts.filter(a => a.statusClass !== 'resolved').length
  }, [patientAlerts])

  const resolvedCount = useMemo(() => {
    return patientAlerts.filter(a => a.statusClass === 'resolved').length
  }, [patientAlerts])

  const filteredAlerts = useMemo(() => {
    if (alertStatusFilter === 'unresolved') return patientAlerts.filter(a => a.statusClass !== 'resolved')
    if (alertStatusFilter === 'resolved') return patientAlerts.filter(a => a.statusClass === 'resolved')
    return patientAlerts
  }, [patientAlerts, alertStatusFilter])

  const totalAlertPages = Math.max(1, Math.ceil(filteredAlerts.length / ALERTS_PER_PAGE))
  const paginatedAlerts = useMemo(() => {
    const start = (alertPage - 1) * ALERTS_PER_PAGE
    return filteredAlerts.slice(start, start + ALERTS_PER_PAGE)
  }, [filteredAlerts, alertPage])



  if (!patient) {
    return <div className="text-center py-12 text-gray-500">ไม่พบข้อมูลผู้ป่วย</div>
  }

  const timeRangeOptions = [
    { label: '24 ชั่วโมง', value: '24h', hours: 24 },
    { label: '7 วัน', value: '7d', hours: 168 },
  ]

  const hrData = useMemo(() => {
    return (health?.heartRate?.[hrRange as TimeRange] || health?.heartRate?.['24h'] || []) as HeartRateEntry[]
  }, [health, hrRange])

  const tempData = useMemo(() => {
    return (health?.temperature?.[tempRange as TimeRange] || health?.temperature?.['24h'] || []) as TemperatureEntry[]
  }, [health, tempRange])

  const avgHR = hrData.length > 0 ? Math.round(hrData.reduce((s: number, d: HeartRateEntry) => s + d.bpm, 0) / hrData.length) : 0
  const avgTemp = tempData.length > 0 ? (tempData.reduce((s: number, d: TemperatureEntry) => s + d.temp, 0) / tempData.length).toFixed(1) : '0'

  const healthScore = calculateHealthScore(patient.id, state.healthData, state.settings)

  const activeFallAlert = state.alerts.find(
    a => a.patientId === patient.id && (a.category === 'fall' || a.category === 'emergency' || a.category === 'device' || a.type.includes('ล้ม')) && a.statusClass !== 'resolved'
  )

  const scoreRing = healthScore >= 90 ? 'stroke-emerald-300' : healthScore >= 70 ? 'stroke-amber-200' : 'stroke-red-300'
  const scoreText = healthScore >= 90 ? 'สุขภาพดีมาก' : healthScore >= 70 ? 'ต้องเฝ้าระวัง' : 'ต้องดูแลเป็นพิเศษ'

  const tabs: { key: ActiveTab; label: string; icon: React.ReactNode }[] = [
    { key: 'vitals', label: 'Vitals', icon: <Activity size={15} /> },
    { key: 'alerts', label: 'แจ้งเตือน', icon: <ShieldAlert size={15} /> },
    { key: 'medical', label: 'ข้อมูลแพทย์', icon: <Stethoscope size={15} /> },
  ]

  // SVG ring circumference for health score
  const radius = 38
  const circ = 2 * Math.PI * radius
  const dash = (healthScore / 100) * circ

  return (
    <div className="flex flex-col lg:flex-row h-[calc(100vh-4rem)] overflow-hidden -m-6">

      {/* ═══════════════════════════════════════════
          LEFT PANEL
      ═══════════════════════════════════════════ */}
      <aside className="w-full lg:w-[320px] shrink-0 overflow-y-auto flex flex-col
                        border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800
                        bg-slate-50/50 dark:bg-slate-900/30 backdrop-blur-xl z-10">

        {/* ── Top bar: Back & Quick Actions ── */}
        <div className="flex items-center justify-between px-5 pt-5 pb-3 shrink-0">
          <motion.button
            whileHover={{ x: -2 }} whileTap={{ scale: 0.96 }}
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-2 text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400
                       transition-all text-xs font-semibold px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <ArrowLeft size={14} />
            <span>กลับหน้ารายชื่อ</span>
          </motion.button>

          {statusInfo && (
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${statusInfo.badgeBg} ${statusInfo.badgeText}`}
              title={patient.lastSync ? `สัญญาณล่าสุด: ${formatDateTime(patient.lastSync)}` : 'ไม่มีข้อมูลการเชื่อมต่อ'}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${statusInfo.dotColor} ${statusInfo.pulse ? 'animate-pulse' : ''}`} />
              {statusInfo.label}
            </span>
          )}
        </div>

        {/* ── Patient Identity Card ── */}
        <div className="flex flex-col items-center text-center px-5 pt-1 pb-4 shrink-0 relative">
          {isLoading ? (
            <div className="flex flex-col items-center gap-3 animate-pulse w-full">
              <Skeleton className="w-20 h-20 rounded-2xl" />
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          ) : (
            <>
              <div className="relative">
                <div className="w-20 h-20 bg-gradient-to-tr from-indigo-50 to-blue-50 dark:from-indigo-950/60 dark:to-slate-800 rounded-2xl flex items-center justify-center
                                border border-indigo-100 dark:border-indigo-900/50 shadow-sm shrink-0">
                  <User size={36} className="text-indigo-600 dark:text-indigo-400" />
                </div>
              </div>
              <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100 mt-3 leading-tight tracking-tight">{patient.name}</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-medium">
                อายุ <span className="font-semibold text-slate-700 dark:text-slate-300">{patient.age}</span> ปี · เพศ{patient.gender}{patient.bloodType ? ` · กรุ๊ปเลือด ${patient.bloodType}` : ''}
              </p>
            </>
          )}
        </div>

        {/* ── Content Sections ── */}
        <div className="flex flex-col gap-4 px-5 pb-5">

          {/* Unified Health Status Card */}
          <div className="bg-white dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/60 rounded-2xl p-4 shadow-xs">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                คะแนนสุขภาพ
              </span>
              <button
                onClick={() => setIsScoreInfoOpen(true)}
                className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 font-medium transition-colors"
                aria-label="ดูเกณฑ์คะแนนสุขภาพ"
              >
                <Info size={13} /> เกณฑ์ประเมิน
              </button>
            </div>

            {isLoading ? (
              <Skeleton className="h-28 rounded-xl" />
            ) : (
              <div className="flex items-center gap-4">
                {/* SVG Gauge */}
                <div className="relative w-20 h-20 shrink-0">
                  <svg className="w-full h-full -rotate-90" viewBox="0 0 90 90">
                    <circle cx="45" cy="45" r={radius} fill="none" strokeWidth="7" className="stroke-slate-100 dark:stroke-slate-700" />
                    <circle
                      cx="45" cy="45" r={radius} fill="none"
                      className={scoreRing}
                      strokeWidth="7"
                      strokeLinecap="round"
                      strokeDasharray={`${dash} ${circ}`}
                      style={{ transition: 'stroke-dasharray 0.6s cubic-bezier(0.4, 0, 0.2, 1)' }}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <motion.span
                      initial={{ scale: 0.7, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ duration: 0.4 }}
                      className={`text-2xl font-black leading-none tracking-tight ${healthScore >= 90 ? 'text-emerald-500' : healthScore >= 70 ? 'text-amber-500' : 'text-red-500'
                        }`}
                    >
                      {healthScore}
                    </motion.span>
                    <span className="text-[10px] font-semibold text-slate-400 uppercase mt-0.5">/ 100</span>
                  </div>
                </div>

                {/* Score Status Badge & Summary */}
                <div className="flex flex-col justify-center min-w-0 flex-1">
                  <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold w-fit ${healthScore >= 90
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                      : healthScore >= 70
                        ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                        : 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300'
                    }`}>
                    {healthScore >= 90 ? <ShieldCheck size={14} /> : <AlertCircle size={14} />}
                    {scoreText}
                  </span>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-snug">
                    {healthScore >= 90
                      ? 'สัญญาณชีพอยู่ในเกณฑ์ปกติทั้งหมด'
                      : healthScore >= 70
                        ? 'พบสัญญาณชีพบางค่าเริ่มเบี่ยงเบน'
                        : 'พบสัญญาณชีพผิดปกติ ควรตรวจสอบด่วน'}
                  </p>
                </div>
              </div>
            )}

            {/* Quick 3-Pill Vitals Bar */}
            <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-slate-100 dark:border-slate-700/60 text-center">
              <div className="bg-slate-50 dark:bg-slate-900/40 rounded-xl p-2.5">
                <p className="text-xs font-medium text-slate-400 dark:text-slate-500">หัวใจ</p>
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200 mt-0.5">{avgHR} <span className="text-xs font-normal text-slate-400">BPM</span></p>
              </div>
              <div className="bg-slate-50 dark:bg-slate-900/40 rounded-xl p-2.5">
                <p className="text-xs font-medium text-slate-400 dark:text-slate-500">อุณหภูมิ</p>
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200 mt-0.5">{avgTemp} <span className="text-xs font-normal text-slate-400">°C</span></p>
              </div>
              <div className={`rounded-xl p-2.5 transition-colors ${activeFallAlert?.severityClass === 'critical'
                  ? 'bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/40'
                  : activeFallAlert
                    ? 'bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/40'
                    : 'bg-slate-50 dark:bg-slate-900/40'
                }`}>
                <p className="text-xs font-medium text-slate-400 dark:text-slate-500">สถานะไม้เท้า</p>
                <p className={`text-sm font-semibold mt-0.5 truncate ${activeFallAlert?.severityClass === 'critical'
                    ? 'text-rose-600 dark:text-rose-400'
                    : activeFallAlert
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }`}>
                  {activeFallAlert
                    ? (activeFallAlert.type.includes('ผู้ป่วยล้ม')
                      ? 'ผู้ป่วยล้ม'
                      : activeFallAlert.type.includes('ไม้เท้าล้ม')
                        ? 'ไม้เท้าล้ม'
                        : 'พบการล้ม')
                    : 'ปกติ'}
                </p>
              </div>
            </div>
          </div>

          {/* Address & Contact Card */}
          <div className="bg-white dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/60 rounded-2xl p-4 shadow-xs space-y-3">
            {/* Address */}
            <div className="space-y-1 pb-2.5 border-b border-slate-100 dark:border-slate-700/60">
              <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 font-semibold text-xs">
                <MapPin size={13} className="text-rose-500 shrink-0" />
                <span>ที่อยู่ปัจจุบัน</span>
              </div>
              <p className="text-slate-700 dark:text-slate-200 text-xs leading-relaxed pl-4 font-medium">
                {patient.address || '— ไม่ระบุที่อยู่ —'}
              </p>
            </div>

            {/* Emergency Contact */}
            <div className="space-y-1 pb-2.5 border-b border-slate-100 dark:border-slate-700/60">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 font-semibold text-xs">
                  <Phone size={13} className="text-emerald-500 shrink-0" />
                  <span>ผู้ติดต่อฉุกเฉิน</span>
                </span>
                {patient.emergencyContact.relation && (
                  <span className="text-xs px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-700/80 text-slate-600 dark:text-slate-300 font-medium">
                    {patient.emergencyContact.relation}
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between pl-4 pt-0.5">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-800 dark:text-slate-200 text-xs truncate leading-tight">
                    {patient.emergencyContact.name || '—'}
                  </p>
                  <p className="text-xs text-slate-400 font-mono mt-0.5">
                    {patient.emergencyContact.phone || '—'}
                  </p>
                </div>
                {patient.emergencyContact.phone && (
                  <a
                    href={`tel:${patient.emergencyContact.phone}`}
                    className="shrink-0 p-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-600 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/60 dark:text-emerald-300 transition-colors shadow-xs"
                    title="โทรหาผู้ติดต่อฉุกเฉิน"
                  >
                    <Phone size={14} />
                  </a>
                )}
              </div>
            </div>

            {/* Device Info & Last Sync */}
            <div className="space-y-1.5 pt-0.5">
              <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                <span className="flex items-center gap-1.5 font-medium text-xs">
                  <Activity size={13} className="text-indigo-500 shrink-0" /> รหัสอุปกรณ์
                </span>
                <span className="font-mono text-xs text-slate-700 dark:text-slate-300 font-semibold truncate max-w-[130px]" title={patient.deviceId || 'ไม่ได้ผูกอุปกรณ์'}>
                  {patient.deviceId || '— ไม่ได้ผูก —'}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 pt-0.5">
                <span className="flex items-center gap-1.5 font-medium text-xs">
                  <Clock size={13} className="text-indigo-500 shrink-0" /> สัญญาณล่าสุด
                </span>
                <span className="font-semibold text-slate-700 dark:text-slate-300 text-xs" title={patient.lastSync ? formatDateTime(patient.lastSync) : ''}>
                  {patient.lastSync ? timeAgo(patient.lastSync) : '—'}
                </span>
              </div>
            </div>
          </div>

        </div>

        {/* ── Action Buttons (pinned bottom) ── */}
        <div className="mt-auto p-5 pt-2 bg-gradient-to-t from-slate-50 dark:from-slate-900/30 to-transparent">
          <div className="space-y-2">
            <motion.button
              whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.98 }}
              onClick={() => setEditModalOpen(true)}
              className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl px-4 py-2.5 text-xs font-semibold shadow-xs transition-all"
            >
              <User size={14} />
              แก้ไขประวัติผู้ป่วย
            </motion.button>
            <motion.button
              whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.98 }}
              onClick={() => setMedicalModalOpen(true)}
              className="w-full flex items-center justify-center gap-2 bg-white dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 rounded-xl px-4 py-2.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700 shadow-xs transition-all"
            >
              <Stethoscope size={14} />
              แก้ไขรายงานแพทย์
            </motion.button>
          </div>
        </div>
      </aside>

      {/* ═══════════════════════════════════════════
          RIGHT PANEL
      ═══════════════════════════════════════════ */}
      <main className="flex-1 flex flex-col overflow-hidden bg-slate-50/50 dark:bg-slate-950">

        {/* ── Modern Segmented / Pill Tab Bar ── */}
        <div className="shrink-0 border-b border-slate-200/80 dark:border-slate-800 px-6 py-3 bg-white dark:bg-slate-900/80 backdrop-blur-md flex items-center justify-between">
          <div className="inline-flex p-1 bg-slate-100 dark:bg-slate-800/80 rounded-xl">
            {tabs.map(tab => {
              const isAlertTab = tab.key === 'alerts'
              return (
                <button
                  key={tab.key}
                  onClick={() => setActiveTab(tab.key)}
                  className={`relative flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all ${activeTab === tab.key
                      ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                    }`}
                >
                  <span className={activeTab === tab.key ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400'}>
                    {tab.icon}
                  </span>
                  <span>{tab.label}</span>
                  {isAlertTab && unresolvedCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full text-xs font-bold bg-rose-500 text-white leading-none">
                      {unresolvedCount}
                    </span>
                  )}
                </button>
              )
            })}
          </div>

          {statusInfo && (
            <div className="hidden sm:flex items-center gap-2 text-xs">
              <span className={`w-2 h-2 rounded-full ${statusInfo.dotColor} ${statusInfo.pulse ? 'animate-pulse' : ''}`} />
              <span className="text-slate-600 dark:text-slate-300 font-medium">
                {statusInfo.status === 'online' ? 'เชื่อมต่อสด (Live)' : statusInfo.label}
              </span>
              {patient.lastSync && (
                <span className="text-slate-400 text-xs">· {timeAgo(patient.lastSync)}</span>
              )}
            </div>
          )}
        </div>

        {/* ── Tab Content ── */}
        <div className="flex-1 overflow-y-auto p-6">

          {/* ══ Tab: Vitals ══ */}
          {activeTab === 'vitals' && (
            <motion.div
              key="vitals"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className="space-y-6"
            >
              {/* Charts row */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                {/* Heart Rate */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 flex flex-col shadow-xs">
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-500 dark:text-rose-400 flex items-center justify-center shrink-0">
                        <Activity size={20} />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm leading-tight">
                            อัตราการเต้นของหัวใจ
                          </h3>
                          <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400">
                            เกณฑ์ปกติ 60-100 BPM
                          </span>
                        </div>
                        <div className="flex items-baseline gap-2 mt-1">
                          <span className="text-2xl font-black text-slate-800 dark:text-slate-100 tracking-tight">
                            {avgHR}
                          </span>
                          <span className="text-xs font-semibold text-slate-400">BPM (เฉลี่ย)</span>
                        </div>
                      </div>
                    </div>

                    <select
                      value={hrRange}
                      onChange={(e) => setHrRange(e.target.value)}
                      className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      {timeRangeOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  </div>

                  {/* Min / Max Metric Bar */}
                  <div className="grid grid-cols-2 gap-2 mb-3 bg-slate-50/80 dark:bg-slate-800/40 rounded-xl p-2.5 text-xs">
                    <div className="flex items-center justify-between px-2">
                      <span className="text-slate-400">ค่าต่ำสุด:</span>
                      <span className="font-bold text-slate-700 dark:text-slate-200">
                        {hrData.length > 0 ? Math.min(...hrData.map(d => d.bpm)) : 0} BPM
                      </span>
                    </div>
                    <div className="flex items-center justify-between px-2 border-l border-slate-200/60 dark:border-slate-700/60">
                      <span className="text-slate-400">ค่าสูงสุด:</span>
                      <span className="font-bold text-slate-700 dark:text-slate-200">
                        {hrData.length > 0 ? Math.max(...hrData.map(d => d.bpm)) : 0} BPM
                      </span>
                    </div>
                  </div>

                  <div className="h-52">
                    {isLoading ? <Skeleton className="w-full h-full rounded-xl" /> : <HeartRateChart data={hrData} />}
                  </div>
                </div>

                {/* Temperature */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 flex flex-col shadow-xs">
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-500 dark:text-amber-400 flex items-center justify-center shrink-0">
                        <Thermometer size={20} />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm leading-tight">
                            อุณหภูมิในร่างกาย
                          </h3>
                          <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400">
                            เกณฑ์ปกติ 36.5-37.5 °C
                          </span>
                        </div>
                        <div className="flex items-baseline gap-2 mt-1">
                          <span className="text-2xl font-black text-slate-800 dark:text-slate-100 tracking-tight">
                            {avgTemp}
                          </span>
                          <span className="text-xs font-semibold text-slate-400">°C (เฉลี่ย)</span>
                        </div>
                      </div>
                    </div>

                    <select
                      value={tempRange}
                      onChange={(e) => setTempRange(e.target.value)}
                      className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      {timeRangeOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  </div>

                  {/* Min / Max Metric Bar */}
                  <div className="grid grid-cols-2 gap-2 mb-3 bg-slate-50/80 dark:bg-slate-800/40 rounded-xl p-2.5 text-xs">
                    <div className="flex items-center justify-between px-2">
                      <span className="text-slate-400">ค่าต่ำสุด:</span>
                      <span className="font-bold text-slate-700 dark:text-slate-200">
                        {tempData.length > 0 ? Math.min(...tempData.map(d => d.temp)).toFixed(1) : '0'} °C
                      </span>
                    </div>
                    <div className="flex items-center justify-between px-2 border-l border-slate-200/60 dark:border-slate-700/60">
                      <span className="text-slate-400">ค่าสูงสุด:</span>
                      <span className="font-bold text-slate-700 dark:text-slate-200">
                        {tempData.length > 0 ? Math.max(...tempData.map(d => d.temp)).toFixed(1) : '0'} °C
                      </span>
                    </div>
                  </div>

                  <div className="h-52">
                    {isLoading ? <Skeleton className="w-full h-full rounded-xl" /> : <TemperatureChart data={tempData} />}
                  </div>
                </div>
              </div>

              {/* Map — sleek with external Google Maps link */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
                <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                      <MapPin size={16} />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200 leading-tight">ตำแหน่งปัจจุบันของผู้ป่วย</h3>
                      <p className="text-xs font-mono text-slate-400 dark:text-slate-500 mt-0.5">
                        พิกัด: {patient.location.lat.toFixed(6)}, {patient.location.lng.toFixed(6)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-1 rounded-full">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      Live GPS
                    </div>
                    <a
                      href={`https://www.google.com/maps?q=${patient.location.lat},${patient.location.lng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 transition-colors"
                    >
                      <span>เปิดใน Google Maps</span>
                      <ExternalLink size={12} />
                    </a>
                  </div>
                </div>
                <div className="relative h-64">
                  {isLoading ? (
                    <Skeleton className="w-full h-full" />
                  ) : (
                    <iframe
                      title="Patient Location"
                      width="100%"
                      height="100%"
                      frameBorder="0"
                      scrolling="no"
                      src={`https://www.openstreetmap.org/export/embed.html?bbox=${patient.location.lng - 0.01},${patient.location.lat - 0.01},${patient.location.lng + 0.01},${patient.location.lat + 0.01}&layer=mapnik&marker=${patient.location.lat},${patient.location.lng}`}
                      className="w-full h-full absolute inset-0"
                    ></iframe>
                  )}
                </div>
              </div>
            </motion.div>
          )}


          {/* ══ Tab: Alerts ══ */}
          {activeTab === 'alerts' && (
            <motion.div
              key="alerts"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22 }}
              className="space-y-4"
            >
              <div className="glass-card rounded-2xl p-6">
                {/* Header with Title & Direct Link to Central Alerts */}
                <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="text-amber-500 shrink-0" size={22} />
                    <h3 className="font-bold text-slate-800 dark:text-slate-200 text-base">
                      ประวัติการแจ้งเตือนของผู้ป่วย
                    </h3>
                    <span className="text-xs px-2.5 py-0.5 rounded-full font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                      {patientAlerts.length}
                    </span>
                  </div>

                  <Link
                    to="/alerts"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors py-1 px-2.5 rounded-lg hover:bg-indigo-50 dark:hover:bg-indigo-950/40"
                  >
                    ดูหน้าจัดการแจ้งเตือนรวม <ChevronRight size={14} />
                  </Link>
                </div>

                {/* Filter Tabs (Only show if there are alerts) */}
                {patientAlerts.length > 0 && (
                  <div className="flex items-center gap-2 mb-4 pb-3 border-b border-slate-100 dark:border-slate-800/80 overflow-x-auto">
                    <button
                      onClick={() => { setAlertStatusFilter('all'); setAlertPage(1) }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${alertStatusFilter === 'all'
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-sm'
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                    >
                      ทั้งหมด ({patientAlerts.length})
                    </button>
                    <button
                      onClick={() => { setAlertStatusFilter('unresolved'); setAlertPage(1) }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${alertStatusFilter === 'unresolved'
                        ? 'bg-red-600 text-white shadow-sm'
                        : 'text-slate-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30'
                        }`}
                    >
                      <span>ยังไม่จัดการ</span>
                      {unresolvedCount > 0 && (
                        <span className={`px-1.5 py-0.5 rounded-full text-xs font-bold leading-none ${alertStatusFilter === 'unresolved' ? 'bg-white/20 text-white' : 'bg-red-100 dark:bg-red-900/60 text-red-600 dark:text-red-300'}`}>
                          {unresolvedCount}
                        </span>
                      )}
                    </button>
                    <button
                      onClick={() => { setAlertStatusFilter('resolved'); setAlertPage(1) }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${alertStatusFilter === 'resolved'
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'text-slate-500 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                        }`}
                    >
                      จัดการแล้ว ({resolvedCount})
                    </button>
                  </div>
                )}

                {/* Alerts List */}
                <div className="space-y-2.5">
                  {paginatedAlerts.length > 0 ? (
                    paginatedAlerts.map(alert => (
                      <div
                        key={alert.id}
                        onClick={() => navigate(`/alerts/${alert.id}`)}
                        role="link"
                        tabIndex={0}
                        onKeyDown={(e) => { if (e.key === 'Enter') navigate(`/alerts/${alert.id}`) }}
                        className={`border rounded-xl p-3.5 transition-all cursor-pointer group ${alert.statusClass === 'resolved'
                          ? 'border-slate-100 dark:border-slate-800/80 bg-white dark:bg-slate-900/50 hover:bg-slate-50 dark:hover:bg-slate-800/50 hover:border-slate-200 dark:hover:border-slate-700'
                          : 'border-red-200 dark:border-red-900/60 bg-red-50/40 dark:bg-red-950/20 hover:bg-red-50 dark:hover:bg-red-900/30 shadow-xs'
                          }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <h4 className={`text-sm font-semibold truncate ${alert.statusClass === 'resolved' ? 'text-slate-800 dark:text-slate-200' : 'text-red-700 dark:text-red-400'}`}>
                                {alert.type}
                              </h4>
                            </div>
                            <p className={`text-xs mt-0.5 ${alert.statusClass === 'resolved' ? 'text-slate-500 dark:text-slate-400' : 'text-red-600 dark:text-red-300 font-medium'}`}>
                              {alert.description}
                            </p>
                            <span className="text-xs text-slate-400 dark:text-slate-500 mt-1.5 flex items-center gap-1.5">
                              <Clock size={12} /> {new Date(alert.timestamp).toLocaleString('th-TH')}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 self-center">
                            <span className={`px-2.5 py-0.5 text-xs font-semibold rounded-full border ${alert.statusClass === 'resolved'
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/50'
                              : alert.statusClass === 'pending'
                                ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/50'
                                : 'bg-red-100 dark:bg-red-900/50 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800/60 animate-pulse'
                              }`}>
                              {alert.status}
                            </span>
                            <ChevronRight size={15} className="text-slate-300 dark:text-slate-600 group-hover:text-indigo-500 dark:group-hover:text-indigo-400 transition-colors" />
                          </div>
                        </div>
                      </div>
                    ))
                  ) : patientAlerts.length > 0 ? (
                    <div className="text-center py-8 text-slate-500 bg-slate-50/50 dark:bg-slate-900/20 rounded-xl border border-slate-100 dark:border-slate-800 border-dashed">
                      <span className="text-xs font-medium block text-slate-400">
                        {alertStatusFilter === 'unresolved' ? 'ไม่มีรายการแจ้งเตือนที่ค้างดำเนินการ' : 'ไม่พบรายการตามตัวกรอง'}
                      </span>
                    </div>
                  ) : (
                    <div className="text-center py-12 text-slate-500 bg-slate-50/50 dark:bg-slate-900/20 rounded-xl border border-slate-100 dark:border-slate-800 border-dashed">
                      <ShieldCheck className="mx-auto mb-2.5 text-emerald-400 opacity-60" size={32} />
                      <span className="text-sm font-medium block text-slate-500 dark:text-slate-400">ไม่มีประวัติการแจ้งเตือนสำหรับผู้ป่วยรายนี้</span>
                      <span className="text-xs text-slate-400 dark:text-slate-500 mt-1 block">ระบบทำงานปกติ ไม่พบเหตุฉุกเฉินหรือค่าวิกฤต</span>
                    </div>
                  )}
                </div>

                {/* Minimalist Pagination Bar */}
                {totalAlertPages > 1 && (
                  <div className="flex items-center justify-between pt-4 mt-4 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500">
                    <span>
                      แสดง {(alertPage - 1) * ALERTS_PER_PAGE + 1} - {Math.min(alertPage * ALERTS_PER_PAGE, filteredAlerts.length)} จากทั้งหมด {filteredAlerts.length} รายการ
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => setAlertPage(p => Math.max(1, p - 1))}
                        disabled={alertPage === 1}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                        aria-label="หน้าก่อนหน้า"
                      >
                        <ChevronLeft size={14} />
                      </button>
                      <span className="px-2 font-medium text-slate-700 dark:text-slate-300">
                        {alertPage} / {totalAlertPages}
                      </span>
                      <button
                        onClick={() => setAlertPage(p => Math.min(totalAlertPages, p + 1))}
                        disabled={alertPage === totalAlertPages}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                        aria-label="หน้าถัดไป"
                      >
                        <ChevronRight size={14} />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* ══ Tab: Medical ══ */}
          {activeTab === 'medical' && (
            <motion.div
              key="medical"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22 }}
            >
              <div className="glass-card rounded-2xl">
                {/* Card header */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-indigo-100 dark:bg-indigo-900/30 flex items-center justify-center">
                      <Stethoscope className="text-indigo-500 dark:text-indigo-400" size={18} />
                    </div>
                    <h3 className="font-bold text-slate-800 dark:text-slate-200 text-sm sm:text-base">ข้อมูลทางการแพทย์</h3>
                  </div>
                  <button
                    onClick={() => setMedicalModalOpen(true)}
                    className="text-indigo-600 dark:text-indigo-400 text-xs font-semibold bg-indigo-50 dark:bg-indigo-900/20 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 border border-indigo-100 dark:border-indigo-800/40 px-3 py-1.5 rounded-lg transition-colors"
                  >
                    แก้ไข / ดูทั้งหมด
                  </button>
                </div>

                {/* Card body */}
                <div className="p-6 sm:p-7">
                  {isLoading ? (
                    <div className="space-y-4">
                      <Skeleton className="h-6 w-1/3" /><Skeleton className="h-4 w-1/2" />
                      <Skeleton className="h-6 w-1/4" /><Skeleton className="h-20 w-full" />
                    </div>
                  ) : (
                    <div className="space-y-6 text-slate-700 dark:text-slate-300">

                      {/* Conditions */}
                      <section>
                        <h4 className="text-xs font-semibold uppercase tracking-wider text-rose-600 dark:text-rose-400 flex items-center gap-2 mb-2.5">
                          <Activity size={15} />
                          โรคประจำตัว
                        </h4>
                        {patient.medical.conditions.length > 0 ? (
                          <ul className="list-disc list-inside space-y-1 ml-1 text-sm leading-relaxed">
                            {patient.medical.conditions.map((c: string, i: number) => (
                              <li key={i}>{c}</li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-xs text-slate-500 italic ml-1">— ไม่มีข้อมูลโรคประจำตัว —</p>
                        )}
                      </section>

                      {/* Allergies */}
                      <section>
                        <h4 className="text-xs font-semibold uppercase tracking-wider text-orange-600 dark:text-orange-400 flex items-center gap-2 mb-2.5">
                          <AlertCircle size={15} />
                          ประวัติการแพ้
                        </h4>
                        {patient.medical.allergies.length > 0 ? (
                          <ul className="list-disc list-inside space-y-1 ml-1 text-sm leading-relaxed">
                            {patient.medical.allergies.map((a: string, i: number) => (
                              <li key={i}>{a}</li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-xs text-slate-500 italic ml-1">— ไม่มีประวัติการแพ้ —</p>
                        )}
                      </section>

                      {/* Medications */}
                      <section>
                        <h4 className="text-xs font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400 flex items-center gap-2 mb-2.5">
                          <Pill size={15} />
                          ยาที่ใช้ประจำ
                        </h4>
                        {patient.medical.medications.length > 0 ? (
                          <ul className="list-disc list-inside space-y-1 ml-1 text-sm leading-relaxed">
                            {patient.medical.medications.slice(0, 10).map((med: string, i: number) => (
                              <li key={i}>{med}</li>
                            ))}
                            {patient.medical.medications.length > 10 && (
                              <li className="list-none mt-2">
                                <button
                                  onClick={() => setMedicalModalOpen(true)}
                                  className="text-indigo-600 dark:text-indigo-400 text-xs font-medium hover:underline"
                                >
                                  + ดูรายการยาเพิ่มเติมอีก {patient.medical.medications.length - 10} รายการ
                                </button>
                              </li>
                            )}
                          </ul>
                        ) : (
                          <p className="text-xs text-slate-500 italic ml-1">— ไม่มีข้อมูลการใช้ยา —</p>
                        )}
                      </section>

                      {/* Notes */}
                      {patient.medical.notes && (
                        <section className="pt-2 border-t border-slate-100 dark:border-slate-800">
                          <h4 className="text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400 flex items-center gap-2 mb-2.5 mt-3">
                            <FileText size={15} />
                            ข้อควรระวัง / หมายเหตุ
                          </h4>
                          <div className="bg-slate-50/70 dark:bg-slate-800/40 rounded-xl p-4 border border-slate-100 dark:border-slate-800">
                            <p className="text-sm leading-relaxed whitespace-pre-wrap text-slate-700 dark:text-slate-300">
                              {patient.medical.notes}
                            </p>
                          </div>
                        </section>
                      )}

                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          )}

        </div>
      </main>

      {/* ═══════════════════════════════════════════
          MODALS
      ═══════════════════════════════════════════ */}
      {patient && <PatientEditModal patient={patient} isOpen={editModalOpen} onClose={() => setEditModalOpen(false)} />}
      {patient && <MedicalInfoModal patient={patient} isOpen={medicalModalOpen} onClose={() => setMedicalModalOpen(false)} />}

      <Modal isOpen={isScoreInfoOpen} onClose={() => setIsScoreInfoOpen(false)} title="เกณฑ์คะแนนสุขภาพ (Health Score)">
        <div className="space-y-5">
          <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed bg-blue-50/50 dark:bg-blue-900/10 p-3 rounded-lg border border-blue-100/50 dark:border-blue-900/30">
            คะแนนสุขภาพเริ่มต้นที่ <strong>100 คะแนน</strong> และคำนวณแบบ Real-time จากสัญญาณชีพล่าสุด (24 ชั่วโมง)
            หากพบค่าผิดปกติ คะแนนจะถูกหักลบตามเกณฑ์ด้านล่าง:
          </p>

          {[
            {
              icon: <Heart size={15} className="text-rose-500" />,
              label: 'อัตราการเต้นของหัวใจ (Heart Rate)',
              rows: [
                { color: 'bg-emerald-400', text: `ปกติ (${state.settings.heartRateThreshold.min + 5}–${state.settings.heartRateThreshold.max - 10} bpm): ไม่หักคะแนน` },
                { color: 'bg-yellow-400', text: `เฝ้าระวัง: -15 คะแนน` },
                { color: 'bg-red-500', text: `วิกฤต (< ${state.settings.heartRateThreshold.min} หรือ > ${state.settings.heartRateThreshold.max} bpm): -35 คะแนน` },
              ]
            },
            {
              icon: <Thermometer size={15} className="text-orange-500" />,
              label: 'อุณหภูมิร่างกาย (Temperature)',
              rows: [
                { color: 'bg-emerald-400', text: `ปกติ (${(state.settings.temperatureThreshold.min + 0.5).toFixed(1)}–${(state.settings.temperatureThreshold.max - 0.5).toFixed(1)} °C): ไม่หักคะแนน` },
                { color: 'bg-yellow-400', text: `เฝ้าระวัง: -15 คะแนน` },
                { color: 'bg-red-500', text: `วิกฤต (< ${state.settings.temperatureThreshold.min} หรือ > ${state.settings.temperatureThreshold.max} °C): -35 คะแนน` },
              ]
            }
          ].map((section, si) => (
            <div key={si} className="bg-white dark:bg-slate-800/50 border border-gray-100 dark:border-slate-700 rounded-xl p-4">
              <h4 className="font-bold text-gray-800 dark:text-gray-100 flex items-center gap-2 mb-3 text-sm">
                {section.icon} {section.label}
              </h4>
              <ul className="space-y-1.5">
                {section.rows.map((row, ri) => (
                  <li key={ri} className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${row.color}`} />
                    {row.text}
                  </li>
                ))}
              </ul>
            </div>
          ))}

          <div className="flex justify-end">
            <button
              onClick={() => setIsScoreInfoOpen(false)}
              className="bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 px-5 py-2 rounded-lg text-sm font-semibold transition-colors"
            >
              เข้าใจแล้ว
            </button>
          </div>
        </div>
      </Modal>

    </div>
  )
}
