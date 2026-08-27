import { useState, useMemo, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, Eye, Activity, MapPin, Info, Heart, Thermometer, ShieldAlert, User, X, ChevronRight } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { timeAgo, formatDateTime, calculateHealthScore, getPatientOnlineStatus } from '../utils'
import { motion, Variants } from 'framer-motion'
import Modal from '../components/Modal'
import AddPatientModal from '../components/AddPatientModal'
import Skeleton from '../components/Skeleton'

export default function PatientList() {
    const { state } = useApp()
    const navigate = useNavigate()
    const [searchQuery, setSearchQuery] = useState('')
    const [statusFilter, setStatusFilter] = useState('')
    const [isScoreInfoOpen, setIsScoreInfoOpen] = useState(false)
    const [isAddModalOpen, setIsAddModalOpen] = useState(false)
    const isLoading = false

    const patientStats = useMemo(() => {
        let online = 0
        let offline = 0
        for (const p of state.patients) {
            const st = getPatientOnlineStatus(p)
            if (st.status === 'online') online++
            else offline++
        }
        return { total: state.patients.length, online, offline }
    }, [state.patients])

    const filtered = useMemo(() => {
        return state.patients.filter(p => {
            if (searchQuery) {
                const q = searchQuery.toLowerCase()
                if (!p.name.toLowerCase().includes(q) && !p.id.toLowerCase().includes(q)) return false
            }
            const st = getPatientOnlineStatus(p)
            if (statusFilter === 'active' && st.status !== 'online') return false
            if (statusFilter === 'offline' && st.status === 'online') return false
            return true
        })
    }, [state.patients, searchQuery, statusFilter])

    const containerVariants: Variants = {
        hidden: { opacity: 0 },
        show: {
            opacity: 1,
            transition: { staggerChildren: 0.05 }
        }
    }

    const itemVariants: Variants = {
        hidden: { opacity: 0 },
        show: { opacity: 1, transition: { duration: 0.2, ease: "easeOut" } }
    }

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-gray-800 dark:text-gray-100">ผู้ใช้ทั้งหมด</h1>
                    <p className="text-gray-600 dark:text-gray-400">จัดการข้อมูลผู้สูงอายุในระบบ</p>
                </div>
                <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => setIsAddModalOpen(true)}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 rounded-xl flex items-center gap-2 text-sm font-semibold transition-colors shadow-sm whitespace-nowrap"
                >
                    + เพิ่มผู้ใช้ใหม่
                </motion.button>
            </div>

            {/* Toolbar (Filters & Search) */}
            <div className="flex flex-col space-y-4 mb-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-200 dark:border-slate-700 pb-4">
                    {/* Status Filters (Pills) */}
                    <div className="flex items-center gap-3">
                        <span className="text-sm font-medium text-gray-500 dark:text-gray-400 hidden sm:block">
                            สถานะ:
                        </span>
                        <div className="flex flex-wrap gap-2">
                            {[
                                { id: '', label: `ทั้งหมด (${patientStats.total})` },
                                { id: 'active', label: `ออนไลน์ (${patientStats.online})` },
                                { id: 'offline', label: `ออฟไลน์ (${patientStats.offline})` }
                            ].map(tab => (
                                <button
                                    key={tab.id}
                                    onClick={() => setStatusFilter(tab.id)}
                                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all border ${statusFilter === tab.id
                                        ? 'bg-slate-800 text-white border-slate-800 dark:bg-slate-200 dark:text-slate-900 dark:border-slate-200 shadow-sm'
                                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-500 hover:bg-slate-50 dark:hover:bg-slate-700'
                                        }`}
                                >
                                    {tab.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Right side Actions (Search + Info) */}
                    <div className="flex items-center gap-3 w-full sm:w-auto">
                        {/* Search Box */}
                        <div className="flex items-center gap-2 bg-white/70 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 w-full sm:w-64 shadow-sm focus-within:ring-2 focus-within:ring-indigo-500 transition-shadow">
                            <Search size={16} className="text-slate-400 shrink-0" />
                            <input
                                type="text"
                                placeholder="ค้นหาชื่อ, ID..."
                                className="bg-transparent outline-none text-sm flex-1 text-slate-700 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500 min-w-0"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Escape') setSearchQuery('')
                                }}
                            />
                            {searchQuery && (
                                <button
                                    onClick={() => setSearchQuery('')}
                                    aria-label="ล้างการค้นหา"
                                    className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors shrink-0"
                                >
                                    <X size={16} />
                                </button>
                            )}
                        </div>

                        {/* Info Button */}
                        <button
                            onClick={() => setIsScoreInfoOpen(true)}
                            className="flex items-center justify-center gap-1.5 w-10 h-10 sm:w-auto sm:px-3 sm:py-2 bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded-xl text-sm font-semibold hover:bg-blue-100 dark:hover:bg-blue-900/50 transition-colors shrink-0 border border-transparent dark:border-blue-800/30"
                            title="เกณฑ์คะแนนสุขภาพ"
                            aria-label="เกณฑ์คะแนนสุขภาพ"
                        >
                            <Info size={18} className="sm:w-4 sm:h-4" />
                            <span className="hidden sm:inline">เกณฑ์คะแนนสุขภาพ</span>
                        </button>
                    </div>
                </div>
            </div>

            {/* Patient Cards */}
            <motion.div
                variants={containerVariants}
                initial="hidden"
                animate="show"
                className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4 sm:gap-5"
            >
                {isLoading ? (
                    // Skeleton Loading
                    Array.from({ length: 8 }).map((_, i) => (
                        <div key={i} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4.5 flex flex-col gap-3">
                            <div className="flex items-center gap-3">
                                <Skeleton className="w-12 h-12 rounded-xl" />
                                <div className="flex-1 space-y-1.5 py-1">
                                    <Skeleton className="h-4 w-3/4" />
                                    <Skeleton className="h-3 w-1/2" />
                                </div>
                            </div>
                            <div className="grid grid-cols-3 gap-2 pt-2">
                                <Skeleton className="h-12 rounded-xl" />
                                <Skeleton className="h-12 rounded-xl" />
                                <Skeleton className="h-12 rounded-xl" />
                            </div>
                        </div>
                    ))
                ) : (
                    filtered.map(patient => {
                        const score = calculateHealthScore(patient.id, state.healthData, state.settings)
                        const hrData = state.healthData[patient.id]?.heartRate['24h']
                        const tempData = state.healthData[patient.id]?.temperature['24h']

                        const avgHR = hrData?.length ? Math.round(hrData.reduce((acc, curr) => acc + curr.bpm, 0) / hrData.length) : '-'
                        const avgTemp = tempData?.length ? (tempData.reduce((acc, curr) => acc + curr.temp, 0) / tempData.length).toFixed(1) : '-'

                        const alertCount = state.alerts.filter(a => a.patientId === patient.id && a.statusClass !== 'resolved').length
                        const statusInfo = getPatientOnlineStatus(patient)

                        return (
                            <motion.div
                                variants={itemVariants}
                                key={patient.id}
                                className={`group relative bg-white dark:bg-slate-900 border rounded-2xl p-5 hover:shadow-md hover:border-indigo-200 dark:hover:border-indigo-900/60 transition-all cursor-pointer flex flex-col justify-between ${
                                    alertCount > 0
                                        ? 'border-red-200/80 dark:border-red-900/50 bg-gradient-to-b from-red-50/20 to-white dark:from-red-950/10 dark:to-slate-900'
                                        : 'border-slate-200/80 dark:border-slate-800 shadow-xs'
                                }`}
                                onClick={() => navigate(`/patients/${patient.id}${alertCount > 0 ? '?tab=alerts' : ''}`)}
                                tabIndex={0}
                                role="link"
                                aria-label={`ดูรายละเอียด ${patient.name}`}
                                onKeyDown={(e) => { if (e.key === 'Enter') navigate(`/patients/${patient.id}${alertCount > 0 ? '?tab=alerts' : ''}`) }}
                            >
                                <div>
                                    {/* Top Row: Avatar + Info + Online Status */}
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="flex items-center gap-3 min-w-0">
                                            <div className="relative shrink-0">
                                                <div className="w-12 h-12 bg-gradient-to-tr from-indigo-50 to-blue-50 dark:from-indigo-950/60 dark:to-slate-800 rounded-xl flex items-center justify-center border border-indigo-100 dark:border-indigo-900/50">
                                                    <User size={22} className="text-indigo-600 dark:text-indigo-400" />
                                                </div>
                                                {alertCount > 0 && (
                                                    <span className="absolute -top-1.5 -right-1.5 flex h-4.5 min-w-4.5 px-1 rounded-full bg-rose-500 text-white text-[10px] font-extrabold items-center justify-center shadow-xs border-2 border-white dark:border-slate-900">
                                                        {alertCount}
                                                    </span>
                                                )}
                                            </div>
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-2">
                                                    <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm truncate leading-tight group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                                                        {patient.name}
                                                    </h3>
                                                    {patient.bloodType && (
                                                        <span className="text-[10px] font-bold px-1.5 py-0.2 bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 rounded">
                                                            {patient.bloodType}
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-medium">
                                                    อายุ {patient.age} ปี · เพศ{patient.gender}
                                                </p>
                                            </div>
                                        </div>

                                        {/* Online Status Badge with Last Sync */}
                                        <span
                                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold shrink-0 border ${statusInfo.badgeBg} ${statusInfo.badgeText}`}
                                            title={patient.lastSync ? `ซิงก์ล่าสุด: ${formatDateTime(patient.lastSync)}` : 'ไม่มีข้อมูลการเชื่อมต่อ'}
                                        >
                                            <span className={`w-1.5 h-1.5 rounded-full ${statusInfo.dotColor} ${statusInfo.pulse ? 'animate-pulse' : ''}`} />
                                            {statusInfo.label}
                                        </span>
                                    </div>

                                    {/* Middle Row: Score + Vitals Bar */}
                                    <div className="mt-4 pt-3.5 border-t border-slate-100 dark:border-slate-800 grid grid-cols-3 gap-2 text-center text-xs">
                                        {/* Health Score */}
                                        <div className="bg-slate-50 dark:bg-slate-800/40 rounded-xl p-2.5 flex flex-col justify-center items-center">
                                            <span className="text-[10px] font-semibold text-slate-400">คะแนน</span>
                                            <span className={`font-black text-sm mt-0.5 ${score >= 90 ? 'text-emerald-500' : score >= 70 ? 'text-amber-500' : 'text-rose-500'}`}>
                                                {score}
                                            </span>
                                        </div>

                                        {/* Heart Rate */}
                                        <div className="bg-slate-50 dark:bg-slate-800/40 rounded-xl p-2.5 flex flex-col justify-center items-center">
                                            <span className="text-[10px] font-semibold text-slate-400 flex items-center gap-1">
                                                <Heart size={10} className="text-rose-400" /> หัวใจ
                                            </span>
                                            <span className="font-bold text-slate-700 dark:text-slate-200 text-sm mt-0.5">
                                                {avgHR} <span className="text-[9px] font-normal text-slate-400">BPM</span>
                                            </span>
                                        </div>

                                        {/* Temperature */}
                                        <div className="bg-slate-50 dark:bg-slate-800/40 rounded-xl p-2.5 flex flex-col justify-center items-center">
                                            <span className="text-[10px] font-semibold text-slate-400 flex items-center gap-1">
                                                <Thermometer size={10} className="text-amber-400" /> อุณหภูมิ
                                            </span>
                                            <span className="font-bold text-slate-700 dark:text-slate-200 text-sm mt-0.5">
                                                {avgTemp} <span className="text-[9px] font-normal text-slate-400">°C</span>
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                {/* Bottom Row: Address or Sync Time + Action */}
                                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
                                    <span className="truncate max-w-[170px] text-slate-400 font-medium">
                                        อัปเดต: {timeAgo(patient.lastSync)}
                                    </span>
                                    <span className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400 group-hover:translate-x-0.5 transition-transform text-[11px]">
                                        ดูข้อมูล <ChevronRight size={13} />
                                    </span>
                                </div>
                            </motion.div>
                        )
                    })
                )}
            </motion.div>

            {filtered.length === 0 && (
                <div className="flex flex-col items-center gap-4 py-20 text-center">
                    <div className="w-16 h-16 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                        <User size={32} className="text-slate-400 dark:text-slate-500" />
                    </div>
                    <div>
                        <p className="font-semibold text-slate-600 dark:text-slate-300">ไม่พบผู้ใช้ที่ค้นหา</p>
                        <p className="text-sm text-slate-400 dark:text-slate-500 mt-1">ลองเปลี่ยนคำค้นหาหรือตัวกรองสถานะ</p>
                    </div>
                </div>
            )}

            {/* Health Score Logic Info Modal */}
            <Modal isOpen={isScoreInfoOpen} onClose={() => setIsScoreInfoOpen(false)} title="เกณฑ์คะแนนสุขภาพ (Health Score)">
                <div className="space-y-6">
                    <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed bg-blue-50/50 dark:bg-blue-900/10 p-3 rounded-lg border border-blue-100/50 dark:border-blue-900/30">
                        คะแนนสุขภาพเริ่มต้นที่ <strong>100 คะแนน</strong> และจะถูกคำนวณแบบ Real-time โดยอ้างอิงจากข้อมูลสัญญาณชีพ (Vitals) ล่าสุดจากไม้เท้าอัจฉริยะ (ในระยะ 24 ชั่วโมง) หากพบค่าที่ผิดปกติ คะแนนจะถูกหักลบตามเกณฑ์ด้านล่างนี้:
                    </p>

                    <div className="space-y-4">
                        {/* Heart Rate Criteria */}
                        <div className="bg-white dark:bg-slate-800/50 border text-sm border-gray-100 dark:border-slate-700 shadow-sm rounded-xl p-4 transition-all text-gray-600 dark:text-gray-300">
                            <h4 className="font-bold text-gray-800 dark:text-gray-100 flex items-center gap-2 mb-3">
                                <Heart size={16} className="text-rose-500" /> อัตราการเต้นของหัวใจ (Heart Rate)
                            </h4>
                            <ul className="space-y-2 ml-1">
                                <li className="flex items-start gap-2">
                                    <span className="w-2 h-2 rounded-full bg-green-400 mt-1.5 flex-shrink-0"></span>
                                    <span><strong>ปกติ ({state.settings.heartRateThreshold.min + 5} - {state.settings.heartRateThreshold.max - 10} bpm):</strong> ไม่หักคะแนน ไร้ความเสี่ยง</span>
                                </li>
                                <li className="flex items-start gap-2">
                                    <span className="w-2 h-2 rounded-full bg-yellow-400 mt-1.5 flex-shrink-0"></span>
                                    <span><strong>เฝ้าระวัง ({state.settings.heartRateThreshold.min}-{state.settings.heartRateThreshold.min + 4} หรือ {state.settings.heartRateThreshold.max - 9}-{state.settings.heartRateThreshold.max} bpm):</strong> <span className="text-yellow-600 font-semibold">-15 คะแนน</span></span>
                                </li>
                                <li className="flex items-start gap-2">
                                    <span className="w-2 h-2 rounded-full bg-red-500 mt-1.5 flex-shrink-0"></span>
                                    <span><strong>วิกฤต (&lt; {state.settings.heartRateThreshold.min} หรือ &gt; {state.settings.heartRateThreshold.max} bpm):</strong> <span className="text-red-600 font-semibold">-35 คะแนน</span></span>
                                </li>
                            </ul>
                        </div>

                        {/* Temperature Criteria */}
                        <div className="bg-white dark:bg-slate-800/50 border text-sm border-gray-100 dark:border-slate-700 shadow-sm rounded-xl p-4 transition-all text-gray-600 dark:text-gray-300">
                            <h4 className="font-bold text-gray-800 dark:text-gray-100 flex items-center gap-2 mb-3">
                                <Thermometer size={16} className="text-orange-500" /> อุณหภูมิร่างกาย (Temperature)
                            </h4>
                            <ul className="space-y-2 ml-1">
                                <li className="flex items-start gap-2">
                                    <span className="w-2 h-2 rounded-full bg-green-400 mt-1.5 flex-shrink-0"></span>
                                    <span><strong>ปกติ ({(state.settings.temperatureThreshold.min + 0.5).toFixed(1)} - {(state.settings.temperatureThreshold.max - 0.5).toFixed(1)} °C):</strong> ไม่หักคะแนน ร่างกายมีอุณหภูมิปกติ</span>
                                </li>
                                <li className="flex items-start gap-2">
                                    <span className="w-2 h-2 rounded-full bg-yellow-400 mt-1.5 flex-shrink-0"></span>
                                    <span><strong>เฝ้าระวัง ({state.settings.temperatureThreshold.min}-{(state.settings.temperatureThreshold.min + 0.4).toFixed(1)} หรือ {(state.settings.temperatureThreshold.max - 0.4).toFixed(1)}-{state.settings.temperatureThreshold.max} °C):</strong> <span className="text-yellow-600 font-semibold">-15 คะแนน</span></span>
                                </li>
                                <li className="flex items-start gap-2">
                                    <span className="w-2 h-2 rounded-full bg-red-500 mt-1.5 flex-shrink-0"></span>
                                    <span><strong>วิกฤต (&lt; {state.settings.temperatureThreshold.min} หรือ &gt; {state.settings.temperatureThreshold.max} °C):</strong> <span className="text-red-600 font-semibold">-35 คะแนน</span></span>
                                </li>
                            </ul>
                        </div>
                    </div>

                    <div className="flex justify-end pt-2">
                        <button
                            onClick={() => setIsScoreInfoOpen(false)}
                            className="bg-gray-100 dark:bg-slate-900/50 hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-700 dark:text-gray-300 px-5 py-2.5 rounded-lg text-sm font-semibold transition-colors"
                        >
                            เข้าใจแล้ว
                        </button>
                    </div>
                </div>
            </Modal>

            {/* Add Patient Modal */}
            <AddPatientModal isOpen={isAddModalOpen} onClose={() => setIsAddModalOpen(false)} />
        </div>
    )
}
