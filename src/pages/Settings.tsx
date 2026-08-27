import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Save, Settings as SettingsIcon, Heart, Thermometer, Info, ShieldCheck, Users, Activity, RotateCcw, LogOut, UserCheck } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { getUserInitials } from '../utils'

const CLINICAL_DEFAULTS = {
    heartRateThreshold: { min: 60, max: 100 },
    temperatureThreshold: { min: 36.5, max: 37.5 },
}

export default function Settings() {
    const { state, dispatch, addToast } = useApp()
    const navigate = useNavigate()
    const [formData, setFormData] = useState(state.settings)

    const handleResetThresholds = () => {
        setFormData(prev => ({
            ...prev,
            heartRateThreshold: { ...CLINICAL_DEFAULTS.heartRateThreshold },
            temperatureThreshold: { ...CLINICAL_DEFAULTS.temperatureThreshold },
        }))
        addToast('คืนค่าเกณฑ์มาตรฐานทางการแพทย์แล้ว', 'success')
    }

    const handleLogout = () => {
        dispatch({ type: 'LOGOUT' })
        navigate('/login')
        addToast('ออกจากระบบเรียบร้อยแล้ว', 'info')
    }

    // Computed stats
    const connectedDevices = state.patients.filter(p => p.deviceId).length

    // Sync theme if changed from the header toggle while on this page
    useEffect(() => {
        setFormData(prev => ({ ...prev, theme: state.settings.theme }))
    }, [state.settings.theme])

    const handleChange = (section: string, field: string, value: string | number) => {
        setFormData(prev => {
            if (section === 'heartRateThreshold') {
                return { ...prev, heartRateThreshold: { ...prev.heartRateThreshold, [field]: Number(value) } }
            }
            if (section === 'temperatureThreshold') {
                return { ...prev, temperatureThreshold: { ...prev.temperatureThreshold, [field]: Number(value) } }
            }
            return { ...prev, [field]: value }
        })
    }

    const isDirty = JSON.stringify(formData) !== JSON.stringify(state.settings)

    const handleSave = (e: React.FormEvent) => {
        e.preventDefault()
        dispatch({ type: 'UPDATE_SETTINGS', payload: formData })
        addToast('บันทึกการตั้งค่าระบบเรียบร้อยแล้ว', 'success')
    }

    const handleCancel = () => {
        setFormData(state.settings)
    }

    return (
        <div className="space-y-8 max-w-3xl mx-auto pb-24 mt-6">
            {/* Page Header */}
            <div className="px-2">
                <h1 className="text-3xl font-black text-gray-800 dark:text-gray-100 tracking-tight">ตั้งค่าระบบ</h1>
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 pb-2">จัดการข้อมูลบัญชีผู้ดูแลและเกณฑ์การแจ้งเตือนสัญญาณชีพ</p>
            </div>

            <div className="space-y-8">
                {/* ── สถานะบัญชี & การเข้าสู่ระบบ ── */}
                <section>
                    <h3 className="text-sm font-semibold text-slate-600 dark:text-slate-300 px-3 mb-2.5 flex items-center gap-2">
                        <UserCheck size={16} className="text-indigo-500" /> บัญชีผู้ดูแลระบบ (Account Session)
                    </h3>
                    <div className="bg-white/80 dark:bg-slate-800/80 backdrop-blur-sm border border-slate-200 dark:border-slate-700/80 rounded-2xl overflow-hidden shadow-sm">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between px-5 py-4 gap-4">
                            <div className="flex items-center gap-3.5">
                                <div className="w-11 h-11 rounded-xl bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold text-sm border border-indigo-100 dark:border-indigo-800/40 shrink-0">
                                    {getUserInitials(state.settings.adminProfile.name, state.settings.adminProfile.email)}
                                </div>
                                <div>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                                            {state.settings.adminProfile.name || state.settings.adminProfile.email?.split('@')[0] || 'ผู้ใช้ระบบ'}
                                        </p>
                                        {state.settings.adminProfile.role && (
                                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-400 text-xs font-medium">
                                                {state.settings.adminProfile.role}
                                            </span>
                                        )}
                                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 text-xs font-medium capitalize">
                                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                            {state.settings.adminProfile.status || 'active'}
                                        </span>
                                    </div>
                                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{state.settings.adminProfile.email}</p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={handleLogout}
                                className="self-start sm:self-center flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-900/20 hover:bg-rose-100 dark:hover:bg-rose-900/40 border border-rose-200 dark:border-rose-800/50 transition-colors"
                            >
                                <LogOut size={14} />
                                ออกจากระบบ
                            </button>
                        </div>
                    </div>
                </section>

                {/* ── เกณฑ์การแจ้งเตือนสัญญาณชีพ ── */}
                <section>
                    <div className="flex items-center justify-between px-3 mb-2.5">
                        <h3 className="text-sm font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-2">
                            <Activity size={16} className="text-indigo-500" /> เกณฑ์เตือนสุขภาพ (Health Thresholds)
                        </h3>
                        <button
                            onClick={handleResetThresholds}
                            className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 font-medium transition-colors"
                        >
                            <RotateCcw size={13} />
                            คืนค่ามาตรฐาน
                        </button>
                    </div>
                    <div className="bg-white/80 dark:bg-slate-800/80 backdrop-blur-sm border border-slate-200 dark:border-slate-700/80 rounded-2xl overflow-hidden shadow-sm">
                        {/* Heart Rate — inline min/max */}
                        <div className="px-5 py-3 bg-slate-50/70 dark:bg-slate-900/40 text-xs font-semibold text-slate-700 dark:text-slate-300 border-b border-slate-100 dark:border-slate-700/60 flex items-center gap-2">
                            <Heart size={14} className="text-rose-500" /> อัตราการเต้นหัวใจ (Heart Rate)
                        </div>
                        <div className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div className="flex-1">
                                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">ช่วงปกติที่ยอมรับได้</p>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">ระบบจะแจ้งเตือนเมื่อค่าอยู่นอกช่วงนี้</p>
                            </div>
                            <div className="flex items-center gap-2.5 self-end sm:self-center shrink-0">
                                <div className="flex flex-col items-center">
                                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">ต่ำสุด</span>
                                    <div className="flex items-center gap-1.5 bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-800/50 rounded-xl px-2.5 py-1.5">
                                        <input
                                            type="number"
                                            value={formData.heartRateThreshold.min}
                                            onChange={(e) => handleChange('heartRateThreshold', 'min', e.target.value)}
                                            className="w-12 text-center text-sm text-rose-600 dark:text-rose-400 font-bold bg-transparent outline-none"
                                        />
                                        <span className="text-xs font-medium text-rose-500/80">BPM</span>
                                    </div>
                                </div>
                                <span className="text-slate-300 dark:text-slate-600 font-light mt-5 text-sm">—</span>
                                <div className="flex flex-col items-center">
                                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">สูงสุด</span>
                                    <div className="flex items-center gap-1.5 bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-800/50 rounded-xl px-2.5 py-1.5">
                                        <input
                                            type="number"
                                            value={formData.heartRateThreshold.max}
                                            onChange={(e) => handleChange('heartRateThreshold', 'max', e.target.value)}
                                            className="w-12 text-center text-sm text-rose-600 dark:text-rose-400 font-bold bg-transparent outline-none"
                                        />
                                        <span className="text-xs font-medium text-rose-500/80">BPM</span>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="h-px bg-slate-100 dark:bg-slate-700/60" />

                        {/* Temperature — inline min/max */}
                        <div className="px-5 py-3 bg-slate-50/70 dark:bg-slate-900/40 text-xs font-semibold text-slate-700 dark:text-slate-300 border-b border-slate-100 dark:border-slate-700/60 flex items-center gap-2">
                            <Thermometer size={14} className="text-amber-500" /> อุณหภูมิร่างกาย (Temperature)
                        </div>
                        <div className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div className="flex-1">
                                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">ช่วงปกติที่ยอมรับได้</p>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">ระบบจะแจ้งเตือนเมื่อค่าอยู่นอกช่วงนี้</p>
                            </div>
                            <div className="flex items-center gap-2.5 self-end sm:self-center shrink-0">
                                <div className="flex flex-col items-center">
                                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">ต่ำสุด</span>
                                    <div className="flex items-center gap-1.5 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/50 rounded-xl px-2.5 py-1.5">
                                        <input
                                            type="number"
                                            step="0.1"
                                            value={formData.temperatureThreshold.min}
                                            onChange={(e) => handleChange('temperatureThreshold', 'min', e.target.value)}
                                            className="w-12 text-center text-sm text-amber-600 dark:text-amber-400 font-bold bg-transparent outline-none"
                                        />
                                        <span className="text-xs font-medium text-amber-600/80">°C</span>
                                    </div>
                                </div>
                                <span className="text-slate-300 dark:text-slate-600 font-light mt-5 text-sm">—</span>
                                <div className="flex flex-col items-center">
                                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">สูงสุด</span>
                                    <div className="flex items-center gap-1.5 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/50 rounded-xl px-2.5 py-1.5">
                                        <input
                                            type="number"
                                            step="0.1"
                                            value={formData.temperatureThreshold.max}
                                            onChange={(e) => handleChange('temperatureThreshold', 'max', e.target.value)}
                                            className="w-12 text-center text-sm text-amber-600 dark:text-amber-400 font-bold bg-transparent outline-none"
                                        />
                                        <span className="text-xs font-medium text-amber-600/80">°C</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>


                {/* ── ข้อมูลระบบ (Read-only) ── */}
                <section>
                    <h3 className="text-sm font-semibold text-slate-600 dark:text-slate-300 px-3 mb-2.5 flex items-center gap-2">
                        <Info size={16} className="text-indigo-500" /> ข้อมูลระบบทั่วไป
                    </h3>
                    <div className="bg-white/80 dark:bg-slate-800/80 backdrop-blur-sm border border-slate-200 dark:border-slate-700/80 rounded-2xl overflow-hidden shadow-sm">
                        <div className="flex items-center justify-between px-5 py-3.5">
                            <div className="flex items-center gap-2.5 text-sm font-medium text-slate-700 dark:text-slate-300">
                                <ShieldCheck size={16} className="text-indigo-500" />
                                เวอร์ชันระบบ
                            </div>
                            <span className="text-sm font-semibold text-slate-600 dark:text-slate-400">v1.0.0</span>
                        </div>
                        <div className="h-px bg-slate-100 dark:bg-slate-700/60 ml-12" />
                        <div className="flex items-center justify-between px-5 py-3.5">
                            <div className="flex items-center gap-2.5 text-sm font-medium text-slate-700 dark:text-slate-300">
                                <Users size={16} className="text-indigo-500" />
                                ผู้ใช้ในระบบ
                            </div>
                            <span className="text-sm font-semibold text-slate-600 dark:text-slate-400">{state.patients.length} คน</span>
                        </div>
                        <div className="h-px bg-slate-100 dark:bg-slate-700/60 ml-12" />
                        <div className="flex items-center justify-between px-5 py-3.5">
                            <div className="flex items-center gap-2.5 text-sm font-medium text-slate-700 dark:text-slate-300">
                                <SettingsIcon size={16} className="text-indigo-500" />
                                อุปกรณ์ที่ผูกไว้
                            </div>
                            <span className="text-sm font-semibold text-slate-600 dark:text-slate-400">{connectedDevices} เครื่อง</span>
                        </div>
                    </div>
                </section>
            </div>

            {/* Unsaved Changes Action Bar */}
            {isDirty && (
                <div className="fixed bottom-6 left-1/2 -translate-x-1/2 w-full max-w-md px-4 z-50">
                    <div className="flex items-center justify-between gap-3 p-3 bg-white/95 dark:bg-slate-800/95 backdrop-blur-md border border-slate-200 dark:border-slate-700 shadow-2xl rounded-2xl animate-in fade-in slide-in-from-bottom-5">
                        <p className="text-sm text-slate-700 dark:text-slate-300 font-bold ml-2">มีการตั้งค่ารอการบันทึก</p>
                        <div className="flex items-center gap-2 shrink-0">
                            <button
                                onClick={handleCancel}
                                className="px-3 py-2 rounded-xl font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors text-xs"
                            >
                                ยกเลิก
                            </button>
                            <button
                                onClick={handleSave}
                                className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-xl flex items-center gap-1.5 font-semibold transition-colors shadow-sm text-xs"
                            >
                                <Save size={14} />
                                บันทึก
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}
