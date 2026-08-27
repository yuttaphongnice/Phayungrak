import { useState, useMemo } from 'react'
import { Save, User, Phone, MapPin, Trash2, Loader2, Activity, Calendar, Heart, ShieldAlert } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { savePatientToSheets, deletePatientFromSheets } from '../services/googleSheetsService'
import Modal from './Modal'
import type { Patient } from '../types'

interface Props {
    patient: Patient
    isOpen: boolean
    onClose: () => void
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

const inputCls = 'w-full bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-gray-100 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 placeholder-gray-400 dark:placeholder-gray-500 transition-all'
const labelCls = 'block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1.5'

export default function PatientEditModal({ patient, isOpen, onClose }: Props) {
    const { dispatch, addToast } = useApp()
    const [deleteModalOpen, setDeleteModalOpen] = useState(false)
    const [isDeleting, setIsDeleting] = useState(false)

    const [form, setForm] = useState({
        name: patient.name || '',
        age: patient.age || 65,
        gender: patient.gender || 'ชาย',
        bloodType: patient.bloodType || 'O',
        address: patient.address || '',
        deviceId: patient.deviceId || '',
        emergencyName: patient.emergencyContact?.name || '',
        emergencyPhone: patient.emergencyContact?.phone || '',
        emergencyRelation: patient.emergencyContact?.relation || 'บุตร',
    })

    const isMacValid = useMemo(() => {
        if (!form.deviceId) return true
        return /^([0-9A-F]{2}:){5}[0-9A-F]{2}$/i.test(form.deviceId)
    }, [form.deviceId])

    function handleChange(field: string, value: string | number) {
        setForm(prev => ({ ...prev, [field]: value }))
    }

    function handleSave(e: React.FormEvent) {
        e.preventDefault()
        if (!form.name.trim()) {
            addToast('กรุณากรอกชื่อ-นามสกุล', 'error')
            return
        }
        if (form.deviceId.trim() && !isMacValid) {
            addToast('รูปแบบ MAC Address ไม่ถูกต้อง (เช่น 20:E7:C8:68:B7:BE)', 'error')
            return
        }

        const updatedPatient: Patient = {
            ...patient,
            name: form.name.trim(),
            age: Number(form.age) || 0,
            gender: form.gender,
            bloodType: form.bloodType,
            address: form.address.trim(),
            deviceId: form.deviceId.trim(),
            emergencyContact: {
                name: form.emergencyName.trim(),
                phone: form.emergencyPhone.trim(),
                relation: form.emergencyRelation.trim(),
            },
        }

        dispatch({
            type: 'UPDATE_PATIENT',
            payload: updatedPatient,
        })
        addToast('บันทึกข้อมูลผู้ป่วยเรียบร้อยแล้ว', 'success')
        onClose()

        // Background sync to sheets
        savePatientToSheets(updatedPatient)
    }

    return (
        <>
            <Modal isOpen={isOpen} onClose={onClose} title={`แก้ไขข้อมูลผู้ป่วย — ${patient.name}`} size="xl">
                <form onSubmit={handleSave} className="-mx-6 -my-4">
                    {/* 2-column compact layout matching AddPatientModal */}
                    <div className="flex flex-col md:flex-row gap-0 divide-y md:divide-y-0 md:divide-x divide-gray-100 dark:divide-slate-800">

                        {/* ── LEFT COLUMN: ข้อมูลส่วนตัว & อุปกรณ์ ── */}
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
                                            type="text" required value={form.name}
                                            onChange={e => handleChange('name', e.target.value)}
                                            className={inputCls} placeholder="นาย สมศักดิ์ สุขสันต์"
                                        />
                                    </div>

                                    {/* อายุ + เพศ + หมู่เลือด */}
                                    <div className="grid grid-cols-3 gap-3">
                                        <div>
                                            <label className={labelCls}>อายุ (ปี)</label>
                                            <input
                                                type="number" min={1} max={130} value={form.age}
                                                onChange={e => handleChange('age', e.target.value)}
                                                className={inputCls}
                                            />
                                        </div>
                                        <div>
                                            <label className={labelCls}>เพศ</label>
                                            <select value={form.gender} onChange={e => handleChange('gender', e.target.value)} className={inputCls}>
                                                <option>ชาย</option><option>หญิง</option><option>อื่นๆ</option><option>ไม่ระบุ</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className={labelCls}>หมู่เลือด</label>
                                            <select value={form.bloodType} onChange={e => handleChange('bloodType', e.target.value)} className={inputCls}>
                                                <option>A</option><option>B</option><option>AB</option><option>O</option><option>ไม่ทราบ</option>
                                            </select>
                                        </div>
                                    </div>

                                    {/* ที่อยู่ */}
                                    <div>
                                        <label className={`${labelCls} flex items-center gap-1`}>
                                            <MapPin size={12} className="text-emerald-500" /> ที่อยู่ปัจจุบัน
                                        </label>
                                        <textarea
                                            value={form.address}
                                            onChange={e => handleChange('address', e.target.value)}
                                            rows={2}
                                            className={`${inputCls} resize-none`}
                                            placeholder="เลขที่, ถนน, แขวง/ตำบล, เขต/อำเภอ, จังหวัด"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Section: ข้อมูลอุปกรณ์ */}
                            <div className="pt-2 border-t border-gray-100 dark:border-slate-800">
                                <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 mb-3">
                                    <Activity size={13} /> อุปกรณ์ไม้เท้าอัจฉริยะ
                                </p>
                                <div>
                                    <div className="flex items-center justify-between mb-1.5">
                                        <label className={`${labelCls} mb-0`}>รหัสอุปกรณ์ (MAC Address)</label>
                                        {form.deviceId && (
                                            <span className={`text-xs font-medium px-2 py-0.5 rounded-md ${isMacValid ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/40' : 'bg-red-50 text-red-500 dark:bg-red-950/60 dark:text-red-400 border border-red-200'}`}>
                                                {isMacValid ? 'รูปแบบถูกต้อง' : 'MAC ไม่ถูกต้อง'}
                                            </span>
                                        )}
                                    </div>
                                    <input
                                        type="text" value={form.deviceId}
                                        onChange={e => handleChange('deviceId', formatMacAddress(e.target.value))}
                                        className={`${inputCls} font-mono uppercase`} placeholder="20:E7:C8:68:B7:BE" maxLength={17}
                                    />
                                    <p className="text-xs text-gray-400 mt-1">ผูกกับไม้เท้าเพื่อดึงค่าสัญญาณชีพและตรวจจับการล้ม</p>
                                </div>
                            </div>
                        </div>

                        {/* ── RIGHT COLUMN: ผู้ติดต่อฉุกเฉิน ── */}
                        <div className="flex-1 px-6 py-4 space-y-4 min-w-0 bg-gray-50/40 dark:bg-slate-900/20">
                            <div>
                                <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 mb-3">
                                    <Phone size={13} className="text-rose-500" /> ผู้ติดต่อฉุกเฉิน
                                </p>
                                <div className="space-y-3">
                                    <div>
                                        <label className={labelCls}>ชื่อ-นามสกุล ผู้ติดต่อ</label>
                                        <input
                                            type="text" value={form.emergencyName}
                                            onChange={e => handleChange('emergencyName', e.target.value)}
                                            className={inputCls} placeholder="นาง สมศรี สุขสันต์"
                                        />
                                    </div>
                                    <div className="grid grid-cols-2 gap-3">
                                        <div>
                                            <label className={labelCls}>เบอร์โทรศัพท์</label>
                                            <input
                                                type="tel" value={form.emergencyPhone}
                                                onChange={e => handleChange('emergencyPhone', formatPhoneNumber(e.target.value))}
                                                className={inputCls} placeholder="081-234-5678" maxLength={12}
                                            />
                                        </div>
                                        <div>
                                            <label className={labelCls}>ความสัมพันธ์</label>
                                            <select value={form.emergencyRelation} onChange={e => handleChange('emergencyRelation', e.target.value)} className={inputCls}>
                                                <option>บุตร</option><option>คู่สมรส</option><option>บิดา/มารดา</option>
                                                <option>พี่น้อง</option><option>ผู้ดูแล</option><option>ญาติ</option><option>อื่นๆ</option>
                                            </select>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Info Box */}
                            <div className="bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/40 rounded-xl p-3.5 mt-4">
                                <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">หมายเหตุข้อมูลผู้ป่วย</p>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                                    การแก้ไขข้อมูลผู้ป่วยจะมีผลต่อการแสดงผลบนแดชบอร์ดและการแจ้งเตือนในระบบทันที
                                </p>
                            </div>
                        </div>
                    </div>

                    {/* Footer */}
                    <div className="flex items-center justify-between px-6 py-3.5 bg-gray-50 dark:bg-slate-900/80 border-t border-gray-100 dark:border-slate-800 rounded-b-2xl">
                        <button
                            type="button"
                            onClick={() => setDeleteModalOpen(true)}
                            className="px-3.5 py-2 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded-xl text-xs font-semibold hover:bg-red-100 dark:hover:bg-red-900/40 transition-colors flex items-center gap-1.5 border border-red-200 dark:border-red-800/40"
                        >
                            <Trash2 size={13} /> ลบผู้ป่วย
                        </button>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={onClose}
                                className="px-4 py-2 text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-slate-700 rounded-xl transition-colors"
                            >
                                ยกเลิก
                            </button>
                            <button
                                type="submit"
                                className="flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 active:scale-95 rounded-xl shadow-xs transition-all"
                            >
                                <Save size={13} /> บันทึกการแก้ไข
                            </button>
                        </div>
                    </div>
                </form>
            </Modal>

            {/* Delete Confirmation */}
            <Modal isOpen={deleteModalOpen} onClose={() => setDeleteModalOpen(false)} title="ยืนยันการลบข้อมูล">
                <div className="space-y-4">
                    <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
                        คุณแน่ใจหรือไม่ว่าต้องการลบข้อมูลของ <strong className="text-gray-800 dark:text-gray-100 font-semibold">{patient.name}</strong>?<br />
                        การกระทำนี้จะลบข้อมูลออกจากระบบและ Google Sheets ทันที
                    </p>
                    <div className="flex justify-end gap-2 pt-4 border-t border-gray-100 dark:border-slate-700">
                        <button
                            type="button"
                            onClick={() => setDeleteModalOpen(false)}
                            className="px-4 py-2 text-xs font-semibold text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-700 rounded-xl transition-colors"
                        >
                            ยกเลิก
                        </button>
                        <button
                            disabled={isDeleting}
                            onClick={async () => {
                                setIsDeleting(true)
                                const ok = await deletePatientFromSheets(patient.id)
                                if (!ok) {
                                    addToast('ลบจาก Google Sheets ไม่สำเร็จ — ลองใหม่อีกครั้ง', 'error')
                                    setIsDeleting(false)
                                    return
                                }
                                dispatch({ type: 'DELETE_PATIENT', payload: patient.id })
                                addToast('ลบข้อมูลผู้ป่วยสำเร็จ', 'success')
                                setDeleteModalOpen(false)
                                onClose()
                            }}
                            className="px-4 py-2 text-xs font-semibold bg-red-600 text-white hover:bg-red-700 disabled:opacity-60 disabled:cursor-not-allowed rounded-xl transition-colors flex items-center gap-1.5 shadow-xs"
                        >
                            {isDeleting ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                            {isDeleting ? 'กำลังลบ...' : 'ยืนยันการลบ'}
                        </button>
                    </div>
                </div>
            </Modal>
        </>
    )
}
