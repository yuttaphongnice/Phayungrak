import { useState } from 'react'
import { Save, User, Phone, MapPin, Trash2, Loader2 } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { savePatientToSheets, deletePatientFromSheets } from '../services/googleSheetsService'
import Modal from './Modal'
import type { Patient } from '../types'

interface Props {
    patient: Patient
    isOpen: boolean
    onClose: () => void
}

export default function PatientEditModal({ patient, isOpen, onClose }: Props) {
    const { dispatch, addToast } = useApp()
    const [deleteModalOpen, setDeleteModalOpen] = useState(false)
    const [isDeleting, setIsDeleting] = useState(false)

    const [form, setForm] = useState({
        name: patient.name,
        age: patient.age,
        gender: patient.gender,
        bloodType: patient.bloodType,
        address: patient.address,
        emergencyName: patient.emergencyContact.name,
        emergencyPhone: patient.emergencyContact.phone,
        emergencyRelation: patient.emergencyContact.relation,
    })

    function handleChange(field: string, value: string) {
        setForm(prev => ({ ...prev, [field]: value }))
    }

    function handleSave() {
        const updatedPatient: Patient = {
            ...patient,
            name: form.name,
            age: Number(form.age),
            gender: form.gender,
            bloodType: form.bloodType,
            address: form.address,
            emergencyContact: {
                name: form.emergencyName,
                phone: form.emergencyPhone,
                relation: form.emergencyRelation,
            },
        };

        dispatch({
            type: 'UPDATE_PATIENT',
            payload: updatedPatient,
        })
        addToast('บันทึกข้อมูลสำเร็จ', 'success')
        onClose()

        // Background sync to sheets
        savePatientToSheets(updatedPatient)
    }

    return (
        <>
            <Modal isOpen={isOpen} onClose={onClose} title={`แก้ไขข้อมูล — ${patient.name}`} size="xl">
                <div className="space-y-6">
                    {/* Profile Header */}
                    <div className="flex items-center gap-4 pb-4 border-b border-gray-100 dark:border-slate-700">
                        <div className="w-14 h-14 bg-gradient-to-br from-indigo-100 to-purple-200 dark:from-indigo-900/40 dark:to-purple-800/40 rounded-full flex items-center justify-center shadow-inner">
                            <User size={26} className="text-indigo-400 dark:text-indigo-300" />
                        </div>
                        <div>
                            <p className="font-semibold text-gray-800 dark:text-gray-100">{patient.name}</p>
                            <p className="text-sm text-gray-500 dark:text-gray-400 flex items-center gap-1.5 mt-1">
                                <span className={`w-2 h-2 rounded-full ${patient.isActive ? 'bg-green-500' : 'bg-gray-400 dark:bg-gray-500'}`} />
                                {patient.isActive ? 'ออนไลน์' : 'ออฟไลน์'} <span className="mx-1">·</span> {patient.deviceId}
                            </p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {/* Left col */}
                        <div className="space-y-5">
                            <h3 className="flex items-center gap-2 text-sm font-semibold text-gray-700 dark:text-gray-300">
                                <User size={15} className="text-indigo-500" /> ข้อมูลส่วนตัว
                            </h3>
                            <div className="grid grid-cols-2 gap-3">
                                <div className="col-span-2">
                                    <label className="block text-xs text-gray-500 dark:text-gray-400 mb-1">ชื่อ-นามสกุล</label>
                                    <input type="text" value={form.name} onChange={e => handleChange('name', e.target.value)}
                                        className="w-full border border-gray-200 dark:border-slate-600 rounded-lg px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-1 focus:ring-indigo-300 bg-white dark:bg-slate-900/50 text-gray-800 dark:text-gray-100" />
                                </div>
                                <div>
                                    <label className="block text-xs text-gray-500 dark:text-gray-400 mb-1">อายุ</label>
                                    <input type="number" value={form.age} onChange={e => handleChange('age', e.target.value)}
                                        className="w-full border border-gray-200 dark:border-slate-600 rounded-lg px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-1 focus:ring-indigo-300 bg-white dark:bg-slate-900/50 text-gray-800 dark:text-gray-100" />
                                </div>
                                <div>
                                    <label className="block text-xs text-gray-500 dark:text-gray-400 mb-1">เพศ</label>
                                    <select value={form.gender} onChange={e => handleChange('gender', e.target.value)}
                                        className="w-full border border-gray-200 dark:border-slate-600 rounded-lg px-3 py-2 text-sm outline-none focus:border-indigo-400 bg-white dark:bg-slate-900/50 text-gray-800 dark:text-gray-100 cursor-pointer">
                                        <option value="ชาย">ชาย</option>
                                        <option value="หญิง">หญิง</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs text-gray-500 dark:text-gray-400 mb-1">หมู่เลือด</label>
                                    <select value={form.bloodType} onChange={e => handleChange('bloodType', e.target.value)}
                                        className="w-full border border-gray-200 dark:border-slate-600 rounded-lg px-3 py-2 text-sm outline-none focus:border-indigo-400 bg-white dark:bg-slate-900/50 text-gray-800 dark:text-gray-100 cursor-pointer">
                                        {['A', 'B', 'AB', 'O'].map(bt => <option key={bt} value={bt}>{bt}</option>)}
                                    </select>
                                </div>
                            </div>

                            <div>
                                <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1">
                                    <MapPin size={13} className="text-green-500" /> ที่อยู่
                                </label>
                                <textarea value={form.address} onChange={e => handleChange('address', e.target.value)}
                                    rows={3}
                                    className="w-full border border-gray-200 dark:border-slate-600 rounded-lg px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-1 focus:ring-indigo-300 resize-none bg-white dark:bg-slate-900/50 text-gray-800 dark:text-gray-100" />
                            </div>
                        </div>

                        {/* Right col */}
                        <div className="space-y-5">
                            <h3 className="flex items-center gap-2 text-sm font-semibold text-gray-700 dark:text-gray-300">
                                <Phone size={15} className="text-red-500" /> ผู้ติดต่อฉุกเฉิน
                            </h3>
                            <div className="space-y-3">
                                <div>
                                    <label className="block text-xs text-gray-500 dark:text-gray-400 mb-1">ชื่อ</label>
                                    <input type="text" value={form.emergencyName} onChange={e => handleChange('emergencyName', e.target.value)}
                                        className="w-full border border-gray-200 dark:border-slate-600 rounded-lg px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-1 focus:ring-indigo-300 bg-white dark:bg-slate-900/50 text-gray-800 dark:text-gray-100" />
                                </div>
                                <div>
                                    <label className="block text-xs text-gray-500 dark:text-gray-400 mb-1">เบอร์โทร</label>
                                    <input type="text" value={form.emergencyPhone} onChange={e => handleChange('emergencyPhone', e.target.value)}
                                        className="w-full border border-gray-200 dark:border-slate-600 rounded-lg px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-1 focus:ring-indigo-300 bg-white dark:bg-slate-900/50 text-gray-800 dark:text-gray-100" />
                                </div>
                                <div>
                                    <label className="block text-xs text-gray-500 dark:text-gray-400 mb-1">ความสัมพันธ์</label>
                                    <input type="text" value={form.emergencyRelation} onChange={e => handleChange('emergencyRelation', e.target.value)}
                                        className="w-full border border-gray-200 dark:border-slate-600 rounded-lg px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-1 focus:ring-indigo-300 bg-white dark:bg-slate-900/50 text-gray-800 dark:text-gray-100" />
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Footer */}
                    <div className="flex items-center justify-between pt-4 border-t border-gray-100 dark:border-slate-700">
                        <button onClick={() => setDeleteModalOpen(true)}
                            className="px-4 py-2 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded-xl text-sm font-medium hover:bg-red-100 dark:hover:bg-red-900/40 transition-colors flex items-center gap-2 border border-red-100 dark:border-red-900/30">
                            <Trash2 size={15} /> ลบข้อมูล
                        </button>
                        <div className="flex gap-3">
                            <button onClick={onClose}
                                className="px-5 py-2 bg-gray-100 dark:bg-slate-700 text-gray-700 dark:text-gray-300 rounded-xl text-sm font-medium hover:bg-gray-200 dark:hover:bg-slate-600 transition-colors">
                                ยกเลิก
                            </button>
                            <button onClick={handleSave}
                                className="px-5 py-2 bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white rounded-xl text-sm font-semibold flex items-center gap-2 shadow-lg shadow-indigo-500/30 transition-all">
                                <Save size={15} /> บันทึก
                            </button>
                        </div>
                    </div>
                </div>
            </Modal>

            {/* Delete Confirmation */}
            <Modal isOpen={deleteModalOpen} onClose={() => setDeleteModalOpen(false)} title="ยืนยันการลบข้อมูล">
                <div className="space-y-4">
                    <p className="text-gray-600 dark:text-gray-300">
                        คุณแน่ใจหรือไม่ว่าต้องการลบข้อมูลของ <strong className="text-gray-800 dark:text-gray-100">{patient.name}</strong>?<br />
                        การกระทำนี้จะลบข้อมูลออกจากระบบทันที
                    </p>
                    <div className="flex justify-end gap-3 pt-4 border-t border-gray-100 dark:border-slate-700">
                        <button onClick={() => setDeleteModalOpen(false)}
                            className="px-4 py-2 text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-700 rounded-lg transition-colors">
                            ยกเลิก
                        </button>
                        <button disabled={isDeleting} onClick={async () => {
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
                            className="px-4 py-2 text-sm bg-red-600 text-white hover:bg-red-700 disabled:opacity-60 disabled:cursor-not-allowed rounded-lg transition-colors flex items-center gap-2">
                            {isDeleting ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
                            {isDeleting ? 'กำลังลบ...' : 'ยืนยันการลบ'}
                        </button>
                    </div>
                </div>
            </Modal>
        </>
    )
}
