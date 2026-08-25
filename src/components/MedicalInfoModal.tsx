import { useState, Dispatch, SetStateAction } from 'react'
import { Save, Plus, X, Pill, AlertTriangle, FileText, Stethoscope } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { savePatientToSheets } from '../services/googleSheetsService'
import Modal from './Modal'
import type { Patient } from '../types'

type ListSectionProps = {
    title: string;
    icon: React.ElementType;
    iconColor: string;
    items: string[];
    setItems: Dispatch<SetStateAction<string[]>>;
    newItem: string;
    setNewItem: Dispatch<SetStateAction<string>>;
    placeholder: string;
    tagColor: string;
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
            <h3 className="flex items-center gap-2 text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3">
                <Icon size={15} className={iconColor} /> {title}
            </h3>
            <div className="flex flex-wrap gap-2 mb-3 min-h-[32px]">
                {items.map((item, i) => (
                    <span key={i} className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm ${tagColor}`}>
                        {item}
                        <button onClick={() => removeItem(i)} className="hover:opacity-60"><X size={13} /></button>
                    </span>
                ))}
                {items.length === 0 && <span className="text-sm text-gray-400 dark:text-gray-500">ยังไม่มีข้อมูล</span>}
            </div>
            <div className="flex gap-2">
                <input type="text" value={newItem} onChange={e => setNewItem(e.target.value)}
                    placeholder={placeholder}
                    className="flex-1 border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-1 focus:ring-indigo-300 bg-white dark:bg-slate-900/50 text-gray-800 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500"
                    onKeyDown={e => { if (e.key === 'Enter') addItem() }} />
                <button onClick={addItem}
                    className="bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 px-3 py-2 rounded-lg hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition-colors border border-indigo-100 dark:border-indigo-800/30">
                    <Plus size={18} />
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

    const [conditions, setConditions] = useState<string[]>(patient.medical.conditions || [])
    const [medications, setMedications] = useState<string[]>(patient.medical.medications || [])
    const [allergies, setAllergies] = useState<string[]>(patient.medical.allergies || [])
    const [notes, setNotes] = useState(patient.medical.notes || '')
    const [newCondition, setNewCondition] = useState('')
    const [newMedication, setNewMedication] = useState('')
    const [newAllergy, setNewAllergy] = useState('')

    function handleSave() {
        const updatedMedical = { conditions, medications, allergies, notes }
        dispatch({
            type: 'UPDATE_MEDICAL',
            payload: {
                patientId: patient.id,
                medical: updatedMedical,
            },
        })
        addToast('บันทึกข้อมูลทางการแพทย์สำเร็จ', 'success')
        onClose()

        // Background sync
        savePatientToSheets({
            ...patient,
            medical: updatedMedical
        })
    }

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={`ข้อมูลทางการแพทย์ — ${patient.name}`} size="xl">
            <div className="space-y-6">
                <ListSection
                    title="โรคประจำตัว" icon={Stethoscope} iconColor="text-blue-500"
                    items={conditions} setItems={setConditions}
                    newItem={newCondition} setNewItem={setNewCondition}
                    placeholder="เพิ่มโรคประจำตัว..."
                    tagColor="bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 border border-blue-100 dark:border-blue-800/30"
                />
                <ListSection
                    title="ยาที่ใช้ประจำ" icon={Pill} iconColor="text-green-500"
                    items={medications} setItems={setMedications}
                    newItem={newMedication} setNewItem={setNewMedication}
                    placeholder="เพิ่มยา..."
                    tagColor="bg-green-50 dark:bg-green-900/30 text-green-700 dark:text-green-400 border border-green-100 dark:border-green-800/30"
                />
                <ListSection
                    title="ประวัติการแพ้ยา" icon={AlertTriangle} iconColor="text-red-500"
                    items={allergies} setItems={setAllergies}
                    newItem={newAllergy} setNewItem={setNewAllergy}
                    placeholder="เพิ่มยาที่แพ้..."
                    tagColor="bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-400 border border-red-100 dark:border-red-800/30"
                />
                <div>
                    <h3 className="flex items-center gap-2 text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                        <FileText size={15} className="text-purple-500" /> หมายเหตุ
                    </h3>
                    <textarea value={notes} onChange={e => setNotes(e.target.value)}
                        rows={3} placeholder="หมายเหตุเพิ่มเติม..."
                        className="w-full border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-2.5 text-sm outline-none focus:border-indigo-400 focus:ring-1 focus:ring-indigo-300 resize-none bg-white dark:bg-slate-900/50 text-gray-800 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500" />
                </div>

                <div className="flex justify-end gap-3 pt-4 border-t border-gray-100 dark:border-slate-700">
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
        </Modal>
    )
}
