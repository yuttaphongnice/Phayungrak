import { useState, Dispatch, SetStateAction } from 'react'
import { Save, Plus, X, Pill, AlertTriangle, FileText, Stethoscope } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { savePatientToSheets } from '../services/googleSheetsService'
import Modal from './Modal'
import type { Patient } from '../types'

const inputCls = 'w-full bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-gray-100 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 placeholder-gray-400 dark:placeholder-gray-500 transition-all'
const labelCls = 'block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1.5'

type ListSectionProps = {
    title: string
    icon: React.ElementType
    iconColor: string
    items: string[]
    setItems: Dispatch<SetStateAction<string[]>>
    newItem: string
    setNewItem: Dispatch<SetStateAction<string>>
    placeholder: string
    tagColor: string
}

function ListSection({ title, icon: Icon, iconColor, items, setItems, newItem, setNewItem, placeholder, tagColor }: ListSectionProps) {
    function addItem() {
        if (!newItem.trim()) return
        setItems([...items, newItem.trim()])
        setNewItem('')
    }
    function removeItem(index: number) {
        setItems(items.filter((_, i) => i !== index))
    }
    return (
        <div>
            <label className={`${labelCls} flex items-center gap-1.5`}>
                <Icon size={13} className={iconColor} /> {title}
            </label>
            <div className="flex flex-wrap gap-1.5 mb-2 min-h-[28px] items-center">
                {items.map((item, i) => (
                    <span key={i} className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium ${tagColor}`}>
                        {item}
                        <button type="button" onClick={() => removeItem(i)} className="hover:opacity-70 text-slate-500 dark:text-slate-400">
                            <X size={12} />
                        </button>
                    </span>
                ))}
                {items.length === 0 && <span className="text-xs text-gray-400 dark:text-gray-500 italic">ยังไม่มีรายการ</span>}
            </div>
            <div className="flex gap-2">
                <input
                    type="text"
                    value={newItem}
                    onChange={e => setNewItem(e.target.value)}
                    placeholder={placeholder}
                    className={`${inputCls} flex-1`}
                    onKeyDown={e => {
                        if (e.key === 'Enter') {
                            e.preventDefault()
                            addItem()
                        }
                    }}
                />
                <button
                    type="button"
                    onClick={addItem}
                    className="bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 px-3.5 py-2 rounded-lg hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition-colors border border-indigo-100 dark:border-indigo-800/40 text-xs font-semibold flex items-center gap-1 shrink-0"
                >
                    <Plus size={14} /> เพิ่ม
                </button>
            </div>
        </div>
    )
}

interface Props {
    patient: Patient
    isOpen: boolean
    onClose: () => void
}

export default function MedicalInfoModal({ patient, isOpen, onClose }: Props) {
    const { dispatch, addToast } = useApp()

    const [conditions, setConditions] = useState<string[]>(patient.medical?.conditions || [])
    const [medications, setMedications] = useState<string[]>(patient.medical?.medications || [])
    const [allergies, setAllergies] = useState<string[]>(patient.medical?.allergies || [])
    const [notes, setNotes] = useState(patient.medical?.notes || '')
    const [newCondition, setNewCondition] = useState('')
    const [newMedication, setNewMedication] = useState('')
    const [newAllergy, setNewAllergy] = useState('')

    function handleSave(e: React.FormEvent) {
        e.preventDefault()
        const updatedMedical = { conditions, medications, allergies, notes: notes.trim() }
        dispatch({
            type: 'UPDATE_MEDICAL',
            payload: {
                patientId: patient.id,
                medical: updatedMedical,
            },
        })
        addToast('บันทึกรายงานทางการแพทย์เรียบร้อยแล้ว', 'success')
        onClose()

        // Background sync to sheets
        savePatientToSheets({
            ...patient,
            medical: updatedMedical
        })
    }

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={`รายงานทางการแพทย์ — ${patient.name}`} size="lg">
            <form onSubmit={handleSave} className="-mx-6 -my-4">
                <div className="px-6 py-5 space-y-5">
                    {/* Header Banner */}
                    <div className="flex items-center gap-2 pb-1 border-b border-gray-100 dark:border-slate-800">
                        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                            <Stethoscope size={13} /> ประวัติและข้อมูลทางการแพทย์
                        </p>
                    </div>

                    {/* Section: โรคประจำตัว */}
                    <ListSection
                        title="โรคประจำตัว (Medical Conditions)"
                        icon={Stethoscope}
                        iconColor="text-blue-500"
                        items={conditions}
                        setItems={setConditions}
                        newItem={newCondition}
                        setNewItem={setNewCondition}
                        placeholder="พิมพ์ชื่อโรค แล้วกด Enter หรือคลิกเพิ่ม..."
                        tagColor="bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/40"
                    />

                    {/* Section: ยาประจำตัว */}
                    <ListSection
                        title="ยาที่ใช้ประจำ (Current Medications)"
                        icon={Pill}
                        iconColor="text-emerald-500"
                        items={medications}
                        setItems={setMedications}
                        newItem={newMedication}
                        setNewItem={setNewMedication}
                        placeholder="พิมพ์ชื่อยา แล้วกด Enter หรือคลิกเพิ่ม..."
                        tagColor="bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/40"
                    />

                    {/* Section: ประวัติแพ้ยา */}
                    <ListSection
                        title="ประวัติการแพ้ยา / แพ้อาหาร (Allergies)"
                        icon={AlertTriangle}
                        iconColor="text-rose-500"
                        items={allergies}
                        setItems={setAllergies}
                        newItem={newAllergy}
                        setNewItem={setNewAllergy}
                        placeholder="พิมพ์รายการที่แพ้ แล้วกด Enter หรือคลิกเพิ่ม..."
                        tagColor="bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/40"
                    />

                    {/* Section: หมายเหตุแพทย์ */}
                    <div>
                        <label className={`${labelCls} flex items-center gap-1.5`}>
                            <FileText size={13} className="text-purple-500" /> หมายเหตุและการดูแลเพิ่มเติม
                        </label>
                        <textarea
                            value={notes}
                            onChange={e => setNotes(e.target.value)}
                            rows={3}
                            placeholder="ระบุข้อควรระวัง หรือคำแนะนำของแพทย์..."
                            className={`${inputCls} resize-none`}
                        />
                    </div>
                </div>

                {/* Footer */}
                <div className="flex items-center justify-end gap-2 px-6 py-3.5 bg-gray-50 dark:bg-slate-900/80 border-t border-gray-100 dark:border-slate-800 rounded-b-2xl">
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
                        <Save size={13} /> บันทึกรายงานแพทย์
                    </button>
                </div>
            </form>
        </Modal>
    )
}
