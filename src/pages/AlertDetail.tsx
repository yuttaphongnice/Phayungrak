import { useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import {
  ArrowLeft,
  AlertTriangle,
  Clock,
  User,
  Tag,
  Shield,
  FileText,
  MessageCircle,
  Phone,
  MapPin,
  Heart,
  Activity,
  CheckCircle2,
  AlertCircle,
  Radio,
  Battery,
  BatteryCharging,
  ExternalLink,
  Copy,
  Check,
  Send,
  PlusCircle,
  Flame,
  HelpCircle,
  Info
} from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { useApp } from '../context/AppContext'
import { timeAgo, getPatientOnlineStatus, parseDate, nowAsStoredTimestamp } from '../utils'
import type { StatusClass } from '../types'
import { saveAlertToSheets } from '../services/googleSheetsService'

export default function AlertDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { state, dispatch, addToast } = useApp()
  const [noteText, setNoteText] = useState('')
  const [copiedId, setCopiedId] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const alert = state.alerts.find(a => a.id === id)
  const actor = state.settings.adminProfile?.name || state.settings.adminProfile?.email || 'ไม่ทราบผู้ใช้'

  if (!alert) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] py-16 text-center">
        <div className="w-16 h-16 bg-rose-50 dark:bg-rose-900/20 text-rose-500 rounded-2xl flex items-center justify-center mb-4">
          <AlertTriangle size={32} />
        </div>
        <h2 className="text-xl font-bold text-gray-800 dark:text-gray-100 mb-2">ไม่พบข้อมูลการแจ้งเตือน</h2>
        <p className="text-gray-500 dark:text-gray-400 text-sm mb-6 max-w-sm">
          รหัสการแจ้งเตือน "{id}" อาจถูกลบ หรือไม่มีอยู่ในระบบ
        </p>
        <button
          onClick={() => navigate('/alerts')}
          className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 rounded-xl text-sm font-semibold transition-colors shadow-sm"
        >
          <ArrowLeft size={16} />
          กลับสู่หน้ารายการแจ้งเตือน
        </button>
      </div>
    )
  }

  const patient = state.patients.find(p => p.id === alert.patientId)

  const severityTheme = {
    critical: {
      bg: 'bg-rose-50/80 dark:bg-rose-950/30',
      border: 'border-rose-200 dark:border-rose-800/60',
      text: 'text-rose-700 dark:text-rose-300',
      badge: 'bg-rose-100 dark:bg-rose-900/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800',
      glow: 'shadow-[0_0_20px_rgba(244,63,94,0.15)]',
      iconBg: 'bg-rose-500 text-white',
      accent: 'text-rose-600 dark:text-rose-400',
    },
    warning: {
      bg: 'bg-amber-50/80 dark:bg-amber-950/30',
      border: 'border-amber-200 dark:border-amber-800/60',
      text: 'text-amber-700 dark:text-amber-300',
      badge: 'bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800',
      glow: 'shadow-[0_0_20px_rgba(245,158,11,0.15)]',
      iconBg: 'bg-amber-500 text-white',
      accent: 'text-amber-600 dark:text-amber-400',
    },
    info: {
      bg: 'bg-blue-50/80 dark:bg-blue-950/30',
      border: 'border-blue-200 dark:border-blue-800/60',
      text: 'text-blue-700 dark:text-blue-300',
      badge: 'bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800',
      glow: 'shadow-[0_0_20px_rgba(59,130,246,0.15)]',
      iconBg: 'bg-blue-500 text-white',
      accent: 'text-blue-600 dark:text-blue-400',
    },
  }

  const sev = severityTheme[alert.severityClass] || severityTheme.info

  function copyAlertId() {
    navigator.clipboard.writeText(alert?.id || '')
    setCopiedId(true)
    addToast('คัดลอกรหัสแจ้งเตือนแล้ว', 'info')
    setTimeout(() => setCopiedId(false), 2000)
  }

  async function handleStatusChange(newStatus: string, newStatusClass: StatusClass) {
    if (!alert) return
    setIsSubmitting(true)
    try {
      const systemNote = { text: `เปลี่ยนสถานะเป็น "${newStatus}"`, time: nowAsStoredTimestamp(), by: actor }
      const updatedAlert = { ...alert, status: newStatus, statusClass: newStatusClass, notes: [...alert.notes, systemNote] }
      await saveAlertToSheets(updatedAlert)
      dispatch({ type: 'UPDATE_ALERT_STATUS', payload: { id: alert.id, status: newStatus, statusClass: newStatusClass } })
      dispatch({ type: 'ADD_ALERT_NOTE', payload: { alertId: alert.id, text: systemNote.text, by: actor } })
      addToast(`อัปเดตสถานะเป็น "${newStatus}" เรียบร้อย`, 'success')
    } catch (e) {
      addToast('เกิดข้อผิดพลาดในการบันทึกสถานะ', 'error')
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleAddNote(resolveAlert: boolean = false) {
    if (!alert) return
    if (!noteText.trim() && !resolveAlert) return

    setIsSubmitting(true)
    try {
      let finalNotes = [...alert.notes]
      if (noteText.trim()) {
        finalNotes.push({ text: noteText.trim(), time: nowAsStoredTimestamp(), by: actor })
        dispatch({ type: 'ADD_ALERT_NOTE', payload: { alertId: alert.id, text: noteText.trim(), by: actor } })
      } else if (resolveAlert) {
        // Resolving without a note still needs an attribution record for the audit trail
        const systemNote = { text: 'ปิดเคสเรียบร้อย', time: nowAsStoredTimestamp(), by: actor }
        finalNotes.push(systemNote)
        dispatch({ type: 'ADD_ALERT_NOTE', payload: { alertId: alert.id, text: systemNote.text, by: actor } })
      }

      if (resolveAlert) {
        const updatedAlert = { ...alert, status: 'จัดการแล้ว', statusClass: 'resolved' as StatusClass, notes: finalNotes }
        await saveAlertToSheets(updatedAlert)
        dispatch({ type: 'UPDATE_ALERT_STATUS', payload: { id: alert.id, status: 'จัดการแล้ว', statusClass: 'resolved' } })
        addToast(noteText.trim() ? 'บันทึกและปิดเคสเรียบร้อยแล้ว' : 'ปิดเคสเรียบร้อยแล้ว', 'success')
      } else {
        const updatedAlert = { ...alert, notes: finalNotes }
        await saveAlertToSheets(updatedAlert)
        addToast('เพิ่มหมายเหตุสำเร็จ', 'success')
      }
      setNoteText('')
    } catch (e) {
      addToast('เกิดข้อผิดพลาดในการบันทึกข้อมูล', 'error')
    } finally {
      setIsSubmitting(false)
    }
  }

  const quickNoteSuggestions = [
    'โทรติดต่อญาติ/ผู้ดูแลแล้ว',
    'ประสานงานทีมแพทย์/กู้ชีพเรียบร้อย',
    'เจ้าหน้าที่เข้าถึงตัวผู้ป่วยแล้ว',
    'ตรวจเช็คแล้ว ผู้ป่วยปลอดภัยดี',
    'สัญญาณเตือนผิดพลาด (False Alarm)'
  ]

  // Formatted date
  const alertDate = parseDate(alert.timestamp)
  const formattedFullDate = alertDate.toLocaleDateString('th-TH', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'Asia/Bangkok',
  })
  const formattedTime = alertDate.toLocaleTimeString('th-TH', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    timeZone: 'Asia/Bangkok',
  })

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      {/* Top Breadcrumb & Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/alerts')}
            className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors shadow-sm group"
            title="กลับไปหน้าการแจ้งเตือน"
          >
            <ArrowLeft size={18} className="group-hover:-translate-x-0.5 transition-transform" />
          </button>
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
              <span>การแจ้งเตือน</span>
              <span>/</span>
              <span>รายละเอียดเคส</span>
            </div>
            <div className="flex items-center gap-2 mt-0.5">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                เคสการแจ้งเตือน
              </h1>
              <button
                onClick={copyAlertId}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors border border-slate-200 dark:border-slate-700"
                title="คลิกเพื่อคัดลอก ID"
              >
                <span>{alert.id}</span>
                {copiedId ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
              </button>
            </div>
          </div>
        </div>

        {/* Action Flow Controls in Header */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Status Badge */}
          <div className="flex items-center gap-2">
            <span className={`px-3 py-1.5 rounded-xl text-xs font-bold ${sev.badge} flex items-center gap-1.5 shadow-sm`}>
              <span className="w-2 h-2 rounded-full bg-current animate-pulse" />
              {alert.severity}
            </span>

            <span className={`px-3 py-1.5 rounded-xl text-xs font-bold shadow-sm flex items-center gap-1.5 ${alert.statusClass === 'resolved'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                : alert.statusClass === 'pending'
                  ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                  : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
              }`}>
              {alert.statusClass === 'resolved' ? (
                <CheckCircle2 size={13} />
              ) : alert.statusClass === 'pending' ? (
                <Clock size={13} />
              ) : (
                <AlertCircle size={13} />
              )}
              {alert.status}
            </span>
          </div>

          {/* Quick Action Trigger */}
          {alert.statusClass === 'unresolved' && (
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              disabled={isSubmitting}
              onClick={() => handleStatusChange('กำลังดำเนินการ', 'pending')}
              className="bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-sm flex items-center gap-1.5"
            >
              <Clock size={14} />
              รับเรื่องด่วน
            </motion.button>
          )}

          {alert.statusClass === 'pending' && (
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              disabled={isSubmitting}
              onClick={() => handleStatusChange('จัดการแล้ว', 'resolved')}
              className="bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-sm flex items-center gap-1.5"
            >
              <CheckCircle2 size={14} />
              ปิดงานเรียบร้อย
            </motion.button>
          )}

          {alert.statusClass === 'resolved' && (
            <button
              disabled={isSubmitting}
              onClick={() => handleStatusChange('กำลังดำเนินการ', 'pending')}
              className="bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 px-3 py-1.5 rounded-xl text-xs font-medium transition-colors border border-slate-200 dark:border-slate-700"
            >
              เปิดเคสใหม่
            </button>
          )}
        </div>
      </div>

      {/* Incident Hero Banner */}
      <div className={`relative overflow-hidden rounded-3xl border-2 ${sev.bg} ${sev.border} ${sev.glow} p-6 sm:p-7 transition-all`}>
        <div className="relative z-10 flex flex-col md:flex-row md:items-start justify-between gap-6">
          <div className="flex items-start gap-4 sm:gap-5">
            <div className={`p-3.5 sm:p-4 rounded-2xl ${sev.iconBg} shadow-md shrink-0`}>
              <AlertTriangle size={28} className="animate-pulse" />
            </div>
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className={`text-xl sm:text-2xl font-bold tracking-tight ${sev.text}`}>
                  {alert.type}
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-black/5 dark:bg-white/10 uppercase tracking-wide">
                  หมวดหมู่: {alert.category}
                </span>
              </div>
              <p className="text-slate-700 dark:text-slate-200 text-base leading-relaxed font-medium">
                {alert.description}
              </p>
              <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-500 dark:text-slate-400">
                <span className="flex items-center gap-1.5 bg-white/70 dark:bg-slate-900/60 px-3 py-1.5 rounded-xl border border-black/5 dark:border-white/5 font-medium shadow-xs">
                  <Clock size={14} className={sev.accent} />
                  <span>{formattedFullDate} เวลา {formattedTime} น.</span>
                </span>
                <span className="flex items-center gap-1 font-semibold text-slate-600 dark:text-slate-300">
                  <span>(เกิดขึ้นเมื่อ {timeAgo(alert.timestamp)})</span>
                </span>
              </div>
            </div>
          </div>

          {/* Quick Contact Badge / Actions */}
          {patient?.emergencyContact && (
            <div className="shrink-0 bg-white/90 dark:bg-slate-900/80 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-sm flex flex-col justify-center min-w-[220px]">
              <span className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">
                ติดต่อฉุกเฉินด่วน
              </span>
              <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                {patient.emergencyContact.name} ({patient.emergencyContact.relation})
              </p>
              <a
                href={`tel:${patient.emergencyContact.phone}`}
                className="mt-2.5 inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 rounded-xl text-xs font-bold transition-all shadow-sm group"
              >
                <Phone size={14} className="transition-transform duration-300 ease-out group-hover:-translate-y-0.5" />
                <span>โทร {patient.emergencyContact.phone}</span>
              </a>
            </div>
          )}
        </div>
      </div>

      {/* Main Grid: Left (Operations & Notes) + Right (Patient & Device Context) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

        {/* Left Column: Response Notes & Timeline (7 cols) */}
        <div className="lg:col-span-7 space-y-6">

          {/* Notes & Actions Card */}
          <div className="glass-card rounded-3xl p-6 sm:p-7 shadow-[0_8px_30px_rgb(0,0,0,0.03)] border border-slate-200 dark:border-slate-800/80">
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                  <MessageCircle size={18} />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">
                    บันทึกการปฏิบัติงาน & ความคืบหน้า
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    บันทึกทุกขั้นตอนการช่วยเหลือและประสานงาน
                  </p>
                </div>
              </div>
              {alert.notes.length > 0 && (
                <span className="bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-300 text-xs font-bold px-2.5 py-1 rounded-full border border-indigo-100 dark:border-indigo-900/60">
                  {alert.notes.length} รายการ
                </span>
              )}
            </div>

            {/* Quick Preset Tags */}
            <div className="mb-4">
              <p className="text-xs font-medium text-slate-400 dark:text-slate-500 mb-2">
                ข้อความด่วนที่ใช้บ่อย:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {quickNoteSuggestions.map((tag, idx) => (
                  <button
                    key={idx}
                    onClick={() => setNoteText(tag)}
                    className="text-xs bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 px-3 py-1.5 rounded-lg transition-colors text-left"
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>

            {/* Note Input Box */}
            <div className="space-y-3 mb-6 bg-slate-50/70 dark:bg-slate-900/40 p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-800">
              <textarea
                rows={2}
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder={alert.statusClass !== 'resolved' ? "พิมพ์บันทึกการช่วยเหลือ, อาการผู้ป่วย, หรือผลการเข้าตรวจ..." : "พิมพ์หมายเหตุเพิ่มเติม..."}
                className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-3 text-sm text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all resize-none shadow-xs"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    handleAddNote(false)
                  }
                }}
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-slate-400 dark:text-slate-500 hidden sm:inline">
                  กด Enter เพื่อบันทึกด่วน (Shift + Enter เพื่อขึ้นบรรทัดใหม่)
                </span>
                <div className="flex items-center gap-2 ml-auto">
                  <button
                    onClick={() => handleAddNote(false)}
                    disabled={!noteText.trim() || isSubmitting}
                    className="inline-flex items-center gap-1.5 bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 disabled:opacity-40 text-white px-4 py-2 rounded-xl text-xs font-semibold transition-all shadow-sm"
                  >
                    <Send size={13} />
                    บันทึกหมายเหตุ
                  </button>
                  {alert.statusClass !== 'resolved' && (
                    <button
                      onClick={() => handleAddNote(true)}
                      disabled={isSubmitting}
                      className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white px-4 py-2 rounded-xl text-xs font-semibold transition-all shadow-sm"
                    >
                      <CheckCircle2 size={13} />
                      บันทึก & ปิดงาน
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Note Timeline List */}
            <div className="space-y-4">
              <h4 className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                ประวัติการดำเนินการ ({alert.notes.length})
              </h4>

              {alert.notes.length > 0 ? (
                <div className="relative pl-6 space-y-4 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200 dark:before:bg-slate-800">
                  {alert.notes.map((note, index) => (
                    <motion.div
                      key={index}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="relative bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs"
                    >
                      {/* Timeline Dot */}
                      <div className="absolute -left-[27px] top-4 w-3.5 h-3.5 rounded-full bg-indigo-500 border-2 border-white dark:border-slate-950 shadow-xs" />

                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 flex items-center gap-1">
                          <User size={12} />
                          {note.by || 'เจ้าหน้าที่ดูแล'}
                        </span>
                        <span className="text-[11px] text-slate-400 dark:text-slate-500 flex items-center gap-1">
                          <Clock size={11} />
                          {parseDate(note.time).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' })} ({timeAgo(note.time)})
                        </span>
                      </div>
                      <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed font-normal">
                        {note.text}
                      </p>
                    </motion.div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-10 px-4 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-900/20">
                  <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mx-auto mb-3">
                    <FileText size={22} className="opacity-60" />
                  </div>
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1">ยังไม่มีบันทึกการปฏิบัติงาน</p>
                  <p className="text-xs text-slate-400 max-w-xs mx-auto">
                    พิมพ์ข้อความด้านบนเพื่อบันทึกการประสานงานหรืออัปเดตสถานะช่วยเหลือ
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Context Information (5 cols) */}
        <div className="lg:col-span-5 space-y-6">

          {/* Patient Card */}
          <div className="glass-card rounded-3xl p-6 shadow-[0_8px_30px_rgb(0,0,0,0.03)] border border-slate-200 dark:border-slate-800/80">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                  <User size={16} />
                </div>
                <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">
                  ข้อมูลผู้สูงอายุ
                </h3>
              </div>
              {patient && (
                <Link
                  to={`/patients/${patient.id}`}
                  className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
                >
                  ดูโปรไฟล์เต็ม
                  <ExternalLink size={12} />
                </Link>
              )}
            </div>

            {patient ? (
              <div className="space-y-4">
                {/* Patient Header Box */}
                <div className="flex items-center gap-3.5 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800">
                  <div className="w-12 h-12 bg-indigo-100 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-300 rounded-2xl flex items-center justify-center font-bold text-lg shrink-0">
                    {patient.name.charAt(0)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-slate-800 dark:text-slate-100 text-base truncate">
                      {patient.name}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      <span>อายุ {patient.age} ปี</span>
                      <span>·</span>
                      <span>เพศ{patient.gender}</span>
                      <span>·</span>
                      <span className="px-1.5 py-0.5 bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 rounded-md font-semibold text-[11px]">
                        กรุ๊ป {patient.bloodType}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Details list */}
                <div className="space-y-2.5 text-xs">
                  <div className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800">
                    <MapPin size={15} className="text-slate-400 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold text-slate-500 dark:text-slate-400 block mb-0.5">ที่อยู่</span>
                      <p className="text-slate-700 dark:text-slate-200 font-medium leading-relaxed">
                        {patient.address || 'ไม่ระบุที่อยู่'}
                      </p>
                    </div>
                  </div>

                  {/* Medical Conditions */}
                  {patient.medical && (
                    <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 space-y-2">
                      <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 font-semibold">
                        <Activity size={14} className="text-indigo-500" />
                        <span>โรคประจำตัว / ข้อควรระวัง</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {patient.medical.conditions?.length > 0 ? (
                          patient.medical.conditions.map((cond, idx) => (
                            <span
                              key={idx}
                              className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-medium text-[11px]"
                            >
                              {cond}
                            </span>
                          ))
                        ) : (
                          <span className="text-slate-400 text-xs">ไม่มีโรคประจำตัวระบุไว้</span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-slate-400 text-xs py-4 text-center">ไม่พบข้อมูลโปรไฟล์ผู้ป่วย</p>
            )}
          </div>

          {/* Device & Hardware Telemetry Card */}
          <div className="glass-card rounded-3xl p-6 shadow-[0_8px_30px_rgb(0,0,0,0.03)] border border-slate-200 dark:border-slate-800/80">
            <div className="flex items-center gap-2 mb-4">
              <div className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950/40 text-teal-600 dark:text-teal-400 flex items-center justify-center">
                <Radio size={16} />
              </div>
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">
                อุปกรณ์ตรวจจับ & สถานะ
              </h3>
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex justify-between items-center py-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400">รหัสอุปกรณ์ (Device ID / MAC)</span>
                <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                  {patient?.mac || 'ยังไม่ระบุอุปกรณ์'}
                </span>
              </div>

              <div className="flex justify-between items-center py-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400">การเชื่อมต่อ</span>
                {(() => {
                  const st = getPatientOnlineStatus(patient || {})
                  return (
                    <span className={`font-semibold flex items-center gap-1.5 ${st.colorClass}`}>
                      <span className={`w-2 h-2 rounded-full ${st.dotColor} ${st.pulse ? 'animate-ping' : ''}`} />
                      {st.label}
                      {patient?.lastSync && (
                        <span className="text-slate-400 dark:text-slate-500 font-normal ml-1">· {st.timeAgoText}</span>
                      )}
                    </span>
                  )
                })()}
              </div>

              <div className="flex justify-between items-center py-2">
                <span className="text-slate-500 dark:text-slate-400">ประเภทเซนเซอร์</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {alert.category === 'fall' ? 'Fall Detection (เซนเซอร์ตรวจจับการล้ม)' : alert.category === 'sos' ? 'SOS Button (ปุ่มฉุกเฉิน)' : 'Health Monitor'}
                </span>
              </div>
            </div>
          </div>

        </div>

      </div>
    </div>
  )
}
