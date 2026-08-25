import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Save, User, Activity, AlertCircle } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { savePatientToSheets } from '../services/googleSheetsService'
import type { Patient } from '../types'
import Modal from './Modal'

interface AddPatientModalProps {
    isOpen: boolean;
    onClose: () => void;
}

export default function AddPatientModal({ isOpen, onClose }: AddPatientModalProps) {
    const navigate = useNavigate()
    const { state, dispatch, addToast } = useApp()

    const [formData, setFormData] = useState({
        name: '',
        age: 65,
        gender: 'ชาย',
        bloodType: 'O',
        deviceId: '',
        emergencyContactName: '',
        emergencyContactPhone: '',
    })

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault()

        if (!formData.name.trim() || !formData.deviceId.trim() || !formData.emergencyContactName.trim() || !formData.emergencyContactPhone.trim()) {
            addToast('กรุณากรอกข้อมูลที่จำเป็นให้ครบถ้วน', 'error')
            return
        }

        const newId = `PT-${Date.now().toString().slice(-6)}`

        const newPatient: Patient = {
            id: newId,
            name: formData.name,
            age: formData.age,
            gender: formData.gender,
            bloodType: formData.bloodType,
            deviceId: formData.deviceId,
            isActive: true,
            location: {
                lat: 13.736717,
                lng: 100.523186,
                label: 'รอการอัปเดตจากอุปกรณ์',
            },
            lastSync: new Date().toISOString(),
            emergencyContact: {
                name: formData.emergencyContactName,
                phone: formData.emergencyContactPhone,
                relation: 'ญาติ',
            },
            address: 'กรุงเทพมหานคร',
            medical: {
                conditions: [],
                medications: [],
                allergies: [],
                notes: '',
            }
        }

        dispatch({ type: 'ADD_PATIENT', payload: newPatient })
        addToast('เพิ่มข้อมูลผู้ป่วยสำเร็จ', 'success')
        onClose()
        navigate(`/patients/${newId}`) // Navigate to new patient profile

        // Background sync to Sheets
        savePatientToSheets(newPatient)
    }

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="เพิ่มผู้ป่วยใหม่ " size="lg">
            <form onSubmit={handleSubmit} className="space-y-6 pt-2">
                {/* Basic Info */}
                <div>
                    <h2 className="flex items-center gap-2 text-lg font-semibold text-gray-800 dark:text-gray-100 mb-4 border-b border-gray-100 dark:border-slate-700 pb-2">
                        <User className="text-indigo-500" size={20} />
                        ข้อมูลส่วนตัว
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="md:col-span-2">
                            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">ชื่อ-นามสกุล <span className="text-red-500">*</span></label>
                            <input
                                type="text"
                                required
                                value={formData.name}
                                onChange={e => setFormData({ ...formData, name: e.target.value })}
                                className="w-full bg-white/50 dark:bg-slate-900/50 border border-gray-200 dark:border-slate-700 rounded-xl px-4 py-2 text-gray-700 dark:text-gray-100 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 placeholder-gray-400 dark:placeholder-gray-500"
                                placeholder="เช่น นาย ใจดี มีสุข"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">อายุ (ปี)</label>
                            <input
                                type="number"
                                required
                                min={1}
                                max={120}
                                value={formData.age}
                                onChange={e => setFormData({ ...formData, age: parseInt(e.target.value) || 0 })}
                                className="w-full bg-white/50 dark:bg-slate-900/50 border border-gray-200 dark:border-slate-700 rounded-xl px-4 py-2 text-gray-700 dark:text-gray-100 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">เพศ</label>
                                <select
                                    value={formData.gender}
                                    onChange={e => setFormData({ ...formData, gender: e.target.value })}
                                    className="w-full bg-white/50 dark:bg-slate-900/50 border border-gray-200 dark:border-slate-700 rounded-xl px-4 py-2 text-gray-700 dark:text-gray-100 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                                >
                                    <option value="ชาย">ชาย</option>
                                    <option value="หญิง">หญิง</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">หมู่เลือด</label>
                                <select
                                    value={formData.bloodType}
                                    onChange={e => setFormData({ ...formData, bloodType: e.target.value })}
                                    className="w-full bg-white/50 dark:bg-slate-900/50 border border-gray-200 dark:border-slate-700 rounded-xl px-4 py-2 text-gray-700 dark:text-gray-100 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                                >
                                    <option value="A">A</option>
                                    <option value="B">B</option>
                                    <option value="AB">AB</option>
                                    <option value="O">O</option>
                                </select>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Device & Contact */}
                <div>
                    <h2 className="flex items-center gap-2 text-lg font-semibold text-gray-800 dark:text-gray-100 mb-4 border-b border-gray-100 dark:border-slate-700 pb-2 mt-8">
                        <Activity className="text-emerald-500" size={20} />
                        ระบบและติดต่อฉุกเฉิน
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="md:col-span-2">
                            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                                รหัสอุปกรณ์ไม้เท้า (MAC Address) <span className="text-red-500">*</span>
                            </label>
                            <input
                                type="text"
                                required
                                value={formData.deviceId}
                                onChange={e => setFormData({ ...formData, deviceId: e.target.value })}
                                className="w-full bg-white dark:bg-slate-900/50 border border-gray-200 dark:border-slate-700 rounded-xl px-4 py-2 text-gray-800 dark:text-white outline-none font-mono focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                                placeholder="เช่น 20:E7:C8:68:B7:BE"
                            />
                            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">ต้องกรอกเป็น MAC Address ของไม้เท้า เพื่อให้ระบบโยงข้อมูลเซ็นเซอร์ได้ถูกต้อง</p>
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1 flex items-center gap-1">
                                <AlertCircle size={14} className="text-rose-500" />
                                ชื่อผู้ติดต่อฉุกเฉิน <span className="text-red-500">*</span>
                            </label>
                            <input
                                type="text"
                                required
                                value={formData.emergencyContactName}
                                onChange={e => setFormData({ ...formData, emergencyContactName: e.target.value })}
                                className="w-full bg-rose-50/30 dark:bg-rose-900/10 border border-rose-200 dark:border-rose-800/50 rounded-xl px-4 py-2 text-gray-700 dark:text-gray-100 outline-none focus:border-rose-400 focus:ring-1 focus:ring-rose-400 placeholder-gray-400 dark:placeholder-gray-500"
                                placeholder="เช่น ลูกชาย, ภรรยา"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1 flex items-center gap-1">
                                เบอร์โทรฉุกเฉิน <span className="text-red-500">*</span>
                            </label>
                            <input
                                type="tel"
                                required
                                value={formData.emergencyContactPhone}
                                onChange={e => setFormData({ ...formData, emergencyContactPhone: e.target.value })}
                                className="w-full bg-rose-50/30 dark:bg-rose-900/10 border border-rose-200 dark:border-rose-800/50 rounded-xl px-4 py-2 text-gray-700 dark:text-gray-100 outline-none focus:border-rose-400 focus:ring-1 focus:ring-rose-400 placeholder-gray-400 dark:placeholder-gray-500"
                                placeholder="080-xxx-xxxx"
                            />
                        </div>
                    </div>
                </div>

                <div className="pt-6 mt-4 flex justify-end gap-3">
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-6 py-2.5 rounded-xl text-sm font-semibold text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 transition-colors"
                    >
                        ยกเลิก
                    </button>
                    <button
                        type="submit"
                        className="px-6 bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white rounded-xl py-2.5 text-sm font-semibold transition-all shadow-lg shadow-indigo-500/30 hover:shadow-indigo-500/50 flex items-center justify-center gap-2"
                    >
                        <Save size={18} />
                        ลงทะเบียนผู้ป่วย
                    </button>
                </div>
            </form>
        </Modal>
    )
}
