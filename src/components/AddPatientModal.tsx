import { useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import {
    Save, User, Activity, AlertCircle, MapPin, Stethoscope,
    Pill, AlertTriangle, FileText, Calendar, CheckCircle2, RotateCcw
} from 'lucide-react'
import { useApp } from '../context/AppContext'
import { savePatientToSheets } from '../services/googleSheetsService'
import type { Patient } from '../types'
import Modal from './Modal'

interface AddPatientModalProps {
    isOpen: boolean
    onClose: () => void
}

function calculateAge(dobString: string): number {
    if (!dobString) return 0
    const birth = new Date(dobString)
    const today = new Date()
    let age = today.getFullYear() - birth.getFullYear()
    const monthDiff = today.getMonth() - birth.getMonth()
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) age--
    return Math.max(0, age)
}

function formatMacAddress(value: string): string {
    const cleaned = value.replace(/[^0-9A-Fa-f]/g, '').toUpperCase().slice(0, 12)
    const parts = cleaned.match(/.{1,2}/g) || []
    return parts.join(':')
}

function formatPhoneNumber(value: string): string {
    const cleaned = value.replace(/\D/g, '').slice(0, 10)
    if (cleaned.startsWith('02')) {
        if (cleaned.length <= 2) return cleaned
        if (cleaned.length <= 5) return `${cleaned.slice(0, 2)}-${cleaned.slice(2)}`
        return `${cleaned.slice(0, 2)}-${cleaned.slice(2, 5)}-${cleaned.slice(5)}`
    }
    if (cleaned.length <= 3) return cleaned
    if (cleaned.length <= 6) return `${cleaned.slice(0, 3)}-${cleaned.slice(3)}`
    return `${cleaned.slice(0, 3)}-${cleaned.slice(3, 6)}-${cleaned.slice(6)}`
}

const INITIAL_FORM = {
    name: '', birthDate: '', age: 65, gender: 'ชาย', bloodType: 'O',
    address: '', deviceId: '',
    emergencyContactName: '', emergencyContactPhone: '', emergencyContactRelation: 'บุตร',
    medicalConditions: '', medicalMedications: '', medicalAllergies: '', medicalNotes: '',
}

const inputCls = 'w-full bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-gray-100 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 placeholder-gray-400 dark:placeholder-gray-500 transition-all'
const labelCls = 'block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1.5'

export default function AddPatientModal({ isOpen, onClose }: AddPatientModalProps) {
    const navigate = useNavigate()
    const { dispatch, addToast } = useApp()
    const [formData, setFormData] = useState(INITIAL_FORM)

    const handleReset = () => {
        setFormData(INITIAL_FORM)
    }

    const handleClose = () => {
        const isDirty = formData.name.trim() || formData.deviceId.trim() || formData.emergencyContactName.trim()
        if (isDirty) {
            if (window.confirm('คุณมีข้อมูลที่ยังไม่ได้บันทึก ต้องการปิดหน้าต่างนี้ใช่หรือไม่?')) {
                handleReset(); onClose()
            }
        } else {
            handleReset(); onClose()
        }
    }

    const handleBirthDateChange = (dateVal: string) => {
        setFormData(prev => ({ ...prev, birthDate: dateVal, age: dateVal ? calculateAge(dateVal) : prev.age }))
    }

    const isMacValid = useMemo(() => /^([0-9A-F]{2}:){5}[0-9A-F]{2}$/i.test(formData.deviceId), [formData.deviceId])

    const set = (field: string, value: string) => setFormData(prev => ({ ...prev, [field]: value }))

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault()
        if (!formData.name.trim()) { addToast('กรุณากรอกชื่อ-นามสกุล', 'error'); return }
        if (!formData.birthDate) { addToast('กรุณาระบุวัน/เดือน/ปีเกิด', 'error'); return }
        if (!formData.deviceId.trim()) { addToast('กรุณากรอกรหัสอุปกรณ์ (MAC Address)', 'error'); return }
        if (!isMacValid) { addToast('รูปแบบ MAC Address ไม่ถูกต้อง (เช่น 20:E7:C8:68:B7:BE)', 'error'); return }
        if (!formData.emergencyContactName.trim() || !formData.emergencyContactPhone.trim()) {
            addToast('กรุณากรอกข้อมูลผู้ติดต่อฉุกเฉินให้ครบถ้วน', 'error'); return
        }

        const newId = `PT-${Date.now().toString().slice(-6)}`
        const split = (s: string) => s.split(',').map(x => x.trim()).filter(Boolean)

        const newPatient: Patient = {
            id: newId,
            name: formData.name.trim(),
            age: Number(formData.age) || 0,
            gender: formData.gender,
            bloodType: formData.bloodType,
            address: formData.address.trim() || 'ไม่ระบุที่อยู่',
            deviceId: formData.deviceId.trim(),
            isActive: false,
            location: { lat: 13.736717, lng: 100.523186, label: 'รอการอัปเดตจากอุปกรณ์' },
            lastSync: '',
            emergencyContact: {
                name: formData.emergencyContactName.trim(),
                phone: formData.emergencyContactPhone.trim(),
                relation: formData.emergencyContactRelation.trim() || 'ญาติ',
            },
            medical: {
                conditions: split(formData.medicalConditions),
                medications: split(formData.medicalMedications),
                allergies: split(formData.medicalAllergies),
                notes: formData.medicalNotes.trim(),
            }
        }

        dispatch({ type: 'ADD_PATIENT', payload: newPatient })
        addToast('เพิ่มข้อมูลผู้ป่วยใหม่เรียบร้อยแล้ว', 'success')
        handleReset(); onClose()
        navigate(`/patients/${newId}`)
        savePatientToSheets(newPatient)
    }

    return (
        <Modal isOpen={isOpen} onClose={handleClose} title="เพิ่มผู้ป่วยใหม่" size="xl">
            <form onSubmit={handleSubmit} className="-mx-6 -my-4">
                {/* 2-column compact layout */}
                <div className="flex flex-col md:flex-row gap-0 divide-y md:divide-y-0 md:divide-x divide-gray-100 dark:divide-slate-800">

                    {/* ── LEFT: ข้อมูลหลัก ── */}
                    <div className="flex-1 px-6 py-4 space-y-4 min-w-0">

                        {/* Section: ข้อมูลส่วนตัว */}
                        <div>
                            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 mb-3">
                                <User size={13} /> ข้อมูลส่วนตัว
                            </p>
                            <div className="space-y-3">
                                {/* ชื่อ */}
                                <div>
                                    <label className={labelCls}>ชื่อ-นามสกุล <span className="text-red-500">*</span></label>
                                    <input
                                        type="text" required value={formData.name}
                                        onChange={e => set('name', e.target.value)}
                                        className={inputCls} placeholder="นาย สมศักดิ์ สุขสันต์"
                                    />
                                </div>

                                {/* วันเกิด + อายุ */}
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className={`${labelCls} flex items-center gap-1`}>
                                            <Calendar size={12} className="text-indigo-400" /> วัน/เดือน/ปีเกิด <span className="text-red-500">*</span>
                                        </label>
                                        <input
                                            type="date" required value={formData.birthDate}
                                            onChange={e => handleBirthDateChange(e.target.value)}
                                            max={new Date().toISOString().split('T')[0]}
                                            className={inputCls}
                                        />
                                    </div>
                                    <div>
                                        <label className={`${labelCls} flex items-center justify-between`}>
                                            <span>อายุ</span>
                                            <span className="text-xs text-gray-400 font-normal">คำนวณอัตโนมัติ</span>
                                        </label>
                                        <div className="w-full bg-gray-50 dark:bg-slate-800/80 border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm font-semibold text-gray-700 dark:text-gray-200 flex items-center justify-between h-[38px]">
                                            <span>{formData.birthDate ? `${formData.age} ปี` : '—'}</span>
                                            {formData.birthDate && (
                                                <span className="text-xs font-medium bg-indigo-50 dark:bg-indigo-950/60 text-indigo-500 px-2 py-0.5 rounded-md border border-indigo-100 dark:border-indigo-900/40">Auto</span>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                {/* เพศ + หมู่เลือด */}
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className={labelCls}>เพศ</label>
                                        <select value={formData.gender} onChange={e => set('gender', e.target.value)} className={inputCls}>
                                            <option>ชาย</option><option>หญิง</option><option>อื่นๆ</option><option>ไม่ระบุ</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className={labelCls}>หมู่เลือด</label>
                                        <select value={formData.bloodType} onChange={e => set('bloodType', e.target.value)} className={inputCls}>
                                            <option>A</option><option>B</option><option>AB</option><option>O</option><option>ไม่ทราบ</option>
                                        </select>
                                    </div>
                                </div>

                                {/* ที่อยู่ */}
                                <div>
                                    <label className={`${labelCls} flex items-center gap-1`}>
                                        <MapPin size={12} className="text-emerald-500" /> ที่อยู่ปัจจุบัน
                                    </label>
                                    <input
                                        type="text" value={formData.address}
                                        onChange={e => set('address', e.target.value)}
                                        className={inputCls} placeholder="เช่น กรุงเทพมหานคร"
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Divider */}
                        <div className="border-t border-gray-100 dark:border-slate-800" />

                        {/* Section: อุปกรณ์ */}
                        <div>
                            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 mb-3">
                                <Activity size={13} /> อุปกรณ์ (MAC Address)
                            </p>
                            <div>
                                <label className={`${labelCls} flex items-center justify-between`}>
                                    <span>รหัสอุปกรณ์ไม้เท้า <span className="text-red-500">*</span></span>
                                    {isMacValid ? (
                                        <span className="text-emerald-600 dark:text-emerald-400 text-xs flex items-center gap-1 font-medium">
                                            <CheckCircle2 size={13} /> ถูกต้อง
                                        </span>
                                    ) : formData.deviceId.length > 0 ? (
                                        <span className="text-amber-500 text-xs font-medium">ระบุให้ครบ 12 หลัก</span>
                                    ) : null}
                                </label>
                                <input
                                    type="text" required maxLength={17}
                                    value={formData.deviceId}
                                    onChange={e => set('deviceId', formatMacAddress(e.target.value))}
                                    className={`${inputCls} font-mono tracking-wider ${isMacValid ? 'border-emerald-400 dark:border-emerald-600' : ''}`}
                                    placeholder="20:E7:C8:68:B7:BE"
                                />
                            </div>
                        </div>

                        {/* Divider */}
                        <div className="border-t border-gray-100 dark:border-slate-800" />

                        {/* Section: ผู้ติดต่อฉุกเฉิน */}
                        <div>
                            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-rose-600 dark:text-rose-400 mb-3">
                                <AlertCircle size={13} /> ผู้ติดต่อฉุกเฉิน
                            </p>
                            <div className="space-y-3">
                                <div>
                                    <label className={labelCls}>ชื่อผู้ติดต่อ <span className="text-red-500">*</span></label>
                                    <input
                                        type="text" required value={formData.emergencyContactName}
                                        onChange={e => set('emergencyContactName', e.target.value)}
                                        className={inputCls} placeholder="เช่น นาง มาลี สุขสันต์"
                                    />
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className={labelCls}>เบอร์โทร <span className="text-red-500">*</span></label>
                                        <input
                                            type="tel" required maxLength={12}
                                            value={formData.emergencyContactPhone}
                                            onChange={e => set('emergencyContactPhone', formatPhoneNumber(e.target.value))}
                                            className={`${inputCls} font-mono`} placeholder="081-234-5678"
                                        />
                                    </div>
                                    <div>
                                        <label className={labelCls}>ความสัมพันธ์</label>
                                        <input
                                            type="text" value={formData.emergencyContactRelation}
                                            onChange={e => set('emergencyContactRelation', e.target.value)}
                                            className={inputCls} placeholder="บุตร, คู่สมรส..."
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* ── RIGHT: ข้อมูลสุขภาพ ── */}
                    <div className="w-full md:w-[42%] shrink-0 px-6 py-4 space-y-3.5 bg-slate-50/60 dark:bg-slate-800/20">
                        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400 mb-3">
                            <Stethoscope size={13} /> ข้อมูลสุขภาพ
                            <span className="text-xs text-gray-400 dark:text-gray-500 font-normal lowercase ml-1">(ไม่บังคับ)</span>
                        </p>

                        <div>
                            <label className={`${labelCls} flex items-center gap-1`}>
                                <Stethoscope size={12} className="text-blue-400" /> โรคประจำตัว
                            </label>
                            <input
                                type="text" value={formData.medicalConditions}
                                onChange={e => set('medicalConditions', e.target.value)}
                                className={inputCls} placeholder="ความดัน, เบาหวาน "
                            />
                        </div>

                        <div>
                            <label className={`${labelCls} flex items-center gap-1`}>
                                <Pill size={12} className="text-emerald-500" /> ยาที่ใช้ประจำ
                            </label>
                            <input
                                type="text" value={formData.medicalMedications}
                                onChange={e => set('medicalMedications', e.target.value)}
                                className={inputCls} placeholder="Amlodipine, Metformin "
                            />
                        </div>

                        <div>
                            <label className={`${labelCls} flex items-center gap-1`}>
                                <AlertTriangle size={12} className="text-rose-500" /> ประวัติการแพ้
                            </label>
                            <input
                                type="text" value={formData.medicalAllergies}
                                onChange={e => set('medicalAllergies', e.target.value)}
                                className={inputCls} placeholder="Penicillin, อาหารทะเล..."
                            />
                        </div>

                        <div>
                            <label className={`${labelCls} flex items-center gap-1`}>
                                <FileText size={12} className="text-purple-500" /> หมายเหตุ / ข้อควรระวัง
                            </label>
                            <textarea
                                rows={3}
                                value={formData.medicalNotes}
                                onChange={e => set('medicalNotes', e.target.value)}
                                className={`${inputCls} resize-none`}
                                placeholder="เช่น ทรงตัวลำบาก ต้องการวอล์กเกอร์..."
                            />
                        </div>

                        {/* hint */}
                        <p className="text-xs text-gray-400 dark:text-gray-500 leading-relaxed pt-1">
                            ข้อมูลในส่วนนี้สามารถแก้ไขเพิ่มเติมได้ภายหลังในหน้าโปรไฟล์ผู้ป่วย
                        </p>
                    </div>
                </div>

                {/* ── Footer ── */}
                <div className="flex items-center justify-between px-6 py-3.5 border-t border-gray-100 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm">
                    <button
                        type="button" onClick={handleReset}
                        className="px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors flex items-center gap-1.5"
                    >
                        <RotateCcw size={13} /> ล้างฟอร์ม
                    </button>
                    <div className="flex items-center gap-2.5">
                        <button
                            type="button" onClick={handleClose}
                            className="px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-slate-700 hover:bg-gray-200 dark:hover:bg-slate-600 transition-colors"
                        >
                            ยกเลิก
                        </button>
                        <button
                            type="submit"
                            className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs sm:text-sm font-semibold transition-all shadow-md shadow-indigo-500/20 flex items-center gap-1.5"
                        >
                            <Save size={14} /> บันทึกข้อมูลผู้ป่วย
                        </button>
                    </div>
                </div>
            </form>
        </Modal>
    )
}
