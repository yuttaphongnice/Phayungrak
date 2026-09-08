import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
    LayoutDashboard, Users, Bell, Shield, Plus, Pencil, Trash2,
    X, Check, AlertTriangle, Activity, Wifi, Save, Eye, EyeOff,
    Search, RefreshCw, ShieldCheck, ShieldOff, Heart, Thermometer,
    Database, CheckCircle2, XCircle, Link2, Unlink, Server,
    Radio, Copy, HardDrive, RefreshCcw, FileText,
    Download, ChevronLeft, ChevronRight, ChevronUp, ChevronDown
} from 'lucide-react'
import { useApp } from '../context/AppContext'
import { parseDate, nowAsStoredTimestamp, csvField } from '../utils'
import {
    fetchAdminAccounts, saveAdminAccount, deleteAdminAccount,
    savePatientToSheets, GOOGLE_SCRIPT_URL, testSheetsConnection,
    fetchBleRows, fetchPatientsFromSheets, fetchAlertsFromSheets,
    fetchDevicesFromSheets, saveDeviceToSheets, deleteDeviceFromSheets
} from '../services/googleSheetsService'
import type { AdminAccount, Patient } from '../types'

type Tab = 'overview' | 'devices' | 'admins' | 'thresholds' | 'system' | 'logs'

const ROLE_LABELS: Record<string, string> = {
    admin: 'Admin',
    doctor: 'Doctor',
    nurse: 'Nurse',
    viewer: 'ผู้ดูระบบ',
}

const ROLE_COLORS: Record<string, string> = {
    admin: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300',
    doctor: 'bg-teal-100 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300',
    nurse: 'bg-pink-100 text-pink-700 dark:bg-pink-900/40 dark:text-pink-300',
    viewer: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
}

// Some existing sheet rows still hold old role values from before roles were standardized/simplified
const LEGACY_ROLE_MAP: Record<string, AdminAccount['role']> = {
    'หมอ': 'doctor',
    'พยาบาล': 'nurse',
    'ผู้ดูแลระบบ': 'admin',
    'superadmin': 'admin',
}
const normalizeRole = (role: string): AdminAccount['role'] =>
    (LEGACY_ROLE_MAP[role] ?? role) as AdminAccount['role']

const STATUS_COLORS: Record<string, string> = {
    active: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
    inactive: 'bg-red-100 text-red-600 dark:bg-red-900/40 dark:text-red-300',
}

const SEVERITY_COLORS: Record<string, string> = {
    critical: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
    warning: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
    info: 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300',
}

const MAC_PATTERN = /^([0-9A-F]{2}:){5}[0-9A-F]{2}$/

function getPaginationRange(currentPage: number, totalPages: number): (number | string)[] {
    if (totalPages <= 7) {
        return Array.from({ length: totalPages }, (_, i) => i + 1)
    }
    if (currentPage <= 3) {
        return [1, 2, 3, 4, '...', totalPages]
    }
    if (currentPage >= totalPages - 2) {
        return [1, '...', totalPages - 3, totalPages - 2, totalPages - 1, totalPages]
    }
    return [1, '...', currentPage - 1, currentPage, currentPage + 1, '...', totalPages]
}

const STATUS_ALERT_COLORS: Record<string, string> = {
    resolved: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
    pending: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
    unresolved: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
}

interface AdminFormData {
    id: string
    name: string
    email: string
    password: string
    role: AdminAccount['role']
    status: 'active' | 'inactive'
}

const emptyForm: AdminFormData = {
    id: '',
    name: '',
    email: '',
    password: '',
    role: 'admin',
    status: 'active',
}

export interface CaneDevice {
    id: string
    name: string
    mac: string
    patientId: string
    lastSeen: string
    status: 'online' | 'offline'
    logCount: number
}

export default function AdminPanel() {
    const { state, dispatch, addToast } = useApp()
    const navigate = useNavigate()
    const [activeTab, setActiveTab] = useState<Tab>('overview')

    // Admin accounts state
    const [admins, setAdmins] = useState<AdminAccount[]>([])
    const [loadingAdmins, setLoadingAdmins] = useState(false)
    const [adminsLoadError, setAdminsLoadError] = useState(false)
    const [showForm, setShowForm] = useState(false)
    const [formData, setFormData] = useState<AdminFormData>(emptyForm)
    const [isEditing, setIsEditing] = useState(false)
    const [savingAdmin, setSavingAdmin] = useState(false)
    const [deletingId, setDeletingId] = useState<string | null>(null)
    const [showPassword, setShowPassword] = useState(false)
    const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)

    // Devices State (master list loaded from Sheet Devices, status enriched from Sheet Logs)
    const [devices, setDevices] = useState<CaneDevice[]>([])
    const [loadingDevices, setLoadingDevices] = useState(false)
    const [devicesLoadError, setDevicesLoadError] = useState(false)
    const [deviceSearch, setDeviceSearch] = useState('')
    const [deviceFilter, setDeviceFilter] = useState<'all' | 'online' | 'offline' | 'unpaired'>('all')
    const [showDeviceModal, setShowDeviceModal] = useState(false)
    const [deviceForm, setDeviceForm] = useState<{ id: string; name: string; mac: string; patientId: string }>({
        id: '',
        name: '',
        mac: '',
        patientId: '',
    })
    const [pairingModalDevice, setPairingModalDevice] = useState<CaneDevice | null>(null)
    const [selectedPairPatientId, setSelectedPairPatientId] = useState('')
    const [savingDevice, setSavingDevice] = useState(false)
    const [deletingDeviceMac, setDeletingDeviceMac] = useState<string | null>(null)
    const [confirmDeleteDeviceMac, setConfirmDeleteDeviceMac] = useState<string | null>(null)

    // Health Thresholds State (Item 2: Global Thresholds without fall detection)
    const [hrThresholds, setHrThresholds] = useState({
        min: state.settings.heartRateThreshold?.min ?? 50,
        max: state.settings.heartRateThreshold?.max ?? 110,
        criticalMax: state.settings.heartRateThreshold?.criticalMax ?? 130,
    })
    const [tempThresholds, setTempThresholds] = useState({
        min: state.settings.temperatureThreshold?.min ?? 35.5,
        max: state.settings.temperatureThreshold?.max ?? 37.5,
        criticalHigh: state.settings.temperatureThreshold?.criticalHigh ?? 38.5,
    })
    const [savingThresholds, setSavingThresholds] = useState(false)

    // System & Maintenance State (Item 6)
    const [dataRetentionDays, setDataRetentionDays] = useState(state.settings.dataRetentionDays || 7)
    const [savingRetention, setSavingRetention] = useState(false)
    const [testingConnection, setTestingConnection] = useState(false)
    const [connectionResult, setConnectionResult] = useState<{ success: boolean; latencyMs: number; error?: string } | null>(null)
    const [forceSyncing, setForceSyncing] = useState(false)
    const [copiedUrl, setCopiedUrl] = useState(false)
    const [showFullUrl, setShowFullUrl] = useState(false)

    // Alert log state
    const [logSearch, setLogSearch] = useState('')
    const [logSortField, setLogSortField] = useState<'timestamp' | 'severityClass' | 'statusClass'>('timestamp')
    const [logSortDir, setLogSortDir] = useState<'asc' | 'desc'>('desc')
    const [logFilter, setLogFilter] = useState<'all' | 'critical' | 'warning' | 'resolved'>('all')
    const [logPage, setLogPage] = useState(1)
    const [logPageSize, setLogPageSize] = useState(10)

    // Guard: ต้องเป็น admin (ยอมรับ "superadmin" ด้วยเผื่อบัญชีเก่าใน Sheet ยังไม่ได้อัปเดต role)
    useEffect(() => {
        const userRole = (state.settings.adminProfile?.role || '').toLowerCase().trim()
        const isAllowed = ['admin', 'ผู้ดูแลระบบ', 'superadmin'].includes(userRole)
        if (!isAllowed) {
            navigate('/', { replace: true })
        }
    }, [state.settings.adminProfile?.role, navigate])

    const patientsRef = useRef(state.patients)
    patientsRef.current = state.patients
    const hasLoadedDevicesRef = useRef(false)

    // Devices sheet is the master list; Logs is only used to derive online/offline status & last-seen
    const loadRealDevices = useCallback(async () => {
        setLoadingDevices(true)
        setDevicesLoadError(false)
        try {
            const [rows, registeredDevices] = await Promise.all([
                fetchBleRows(15),
                fetchDevicesFromSheets(),
            ])

            if (registeredDevices === null) {
                setDevicesLoadError(true)
                addToast('โหลดรายการไม้เท้าจากชีตไม่สำเร็จ ตรวจสอบการเชื่อมต่อแล้วลองใหม่', 'error')
                return
            }

            // 1. Build lastSeen/count per MAC from Sheet Logs (status only, not for discovering devices)
            const logMap = new Map<string, { lastSeen: string; count: number }>()
            if (rows && Array.isArray(rows)) {
                for (const r of rows) {
                    if (!r.mac) continue
                    const cleanMac = r.mac.trim().toUpperCase()
                    const existing = logMap.get(cleanMac)
                    if (!existing) {
                        logMap.set(cleanMac, { lastSeen: r.timestamp || '', count: 1 })
                    } else {
                        existing.count++
                        if (r.timestamp && (!existing.lastSeen || parseDate(r.timestamp).getTime() > parseDate(existing.lastSeen).getTime())) {
                            existing.lastSeen = r.timestamp
                        }
                    }
                }
            }

            // 2. Sheet Devices is the source of truth for which canes exist
            const currentPatients = patientsRef.current
            const now = Date.now()
            const deviceList: CaneDevice[] = []

            if (registeredDevices && Array.isArray(registeredDevices)) {
                for (const d of registeredDevices) {
                    if (!d.mac) continue
                    const cleanMac = String(d.mac).trim().toUpperCase()
                    const info = logMap.get(cleanMac)
                    const lastTime = info?.lastSeen ? parseDate(info.lastSeen).getTime() : 0
                    // If last log is within last 12 hours (today), consider online
                    const isOnline = lastTime > 0 && (now - lastTime) < (12 * 60 * 60 * 1000)
                    const pairedPatient = currentPatients.find(
                        p => p.mac && p.mac.trim().toUpperCase() === cleanMac
                    )

                    deviceList.push({
                        id: String(d.id || cleanMac),
                        name: String(d.name || `ไม้เท้า (${cleanMac.slice(-8)})`),
                        mac: cleanMac,
                        patientId: pairedPatient ? pairedPatient.id : String(d.patientId || ''),
                        lastSeen: info?.lastSeen || '',
                        status: isOnline ? 'online' : 'offline',
                        logCount: info?.count || 0,
                    })
                }
            }

            setDevices(deviceList)
        } catch (err) {
            console.error('Failed to load real devices from sheets', err)
            setDevicesLoadError(true)
            addToast('เกิดข้อผิดพลาดขณะโหลดรายการไม้เท้า', 'error')
        } finally {
            setLoadingDevices(false)
        }
    }, [addToast])

    // Load devices once on initial mount
    useEffect(() => {
        if (!hasLoadedDevicesRef.current) {
            hasLoadedDevicesRef.current = true
            loadRealDevices()
        }
    }, [loadRealDevices])

    // Check the Sheets connection once on mount so the overview's "สถานะฐานข้อมูล" card
    // never sits on the flat "ยังไม่ได้ทดสอบ" placeholder — no toast, this runs silently
    useEffect(() => {
        testSheetsConnection().then(setConnectionResult)
    }, [])

    // Update pairing status locally when patients change, WITHOUT re-fetching network logs
    useEffect(() => {
        setDevices(prev => {
            if (prev.length === 0) return prev
            return prev.map(d => {
                const pairedPatient = state.patients.find(
                    p => p.mac && p.mac.trim().toUpperCase() === d.mac
                )
                return {
                    ...d,
                    patientId: pairedPatient ? pairedPatient.id : d.patientId,
                }
            })
        })
    }, [state.patients])

    // Load admins from Google Sheets
    const loadAdmins = useCallback(async () => {
        setLoadingAdmins(true)
        setAdminsLoadError(false)
        const data = await fetchAdminAccounts()
        if (data === null) {
            // Fetch failed — do NOT fall back to fake seed data, that would look like real accounts
            setAdminsLoadError(true)
            addToast('โหลดรายชื่อ Admin จากชีตไม่สำเร็จ ตรวจสอบการเชื่อมต่อแล้วลองใหม่', 'error')
        } else if (data.length > 0) {
            setAdmins(data.map((a: any) => ({
                id: String(a.id || a.email || ''),
                name: a.name || '',
                email: a.email || '',
                role: a.role ? normalizeRole(a.role) : 'admin',
                status: a.status || 'active',
                createdAt: a.createdAt || '',
            })))
        } else {
            // Sheet reachable but genuinely empty — seed a default account for first-time setup
            setAdmins([
                { id: '1', name: 'Admin User', email: 'admin@phayungrak.com', role: 'admin', status: 'active', createdAt: nowAsStoredTimestamp() },
            ])
        }
        setLoadingAdmins(false)
    }, [addToast])

    // Load admins once on mount too so the overview/system stat cards show a real count,
    // not the "|| 2" fallback, even if the user never opens the Admins tab
    const hasLoadedAdminsRef = useRef(false)
    useEffect(() => {
        if (!hasLoadedAdminsRef.current) {
            hasLoadedAdminsRef.current = true
            loadAdmins()
        }
    }, [loadAdmins])

    useEffect(() => {
        if (activeTab === 'admins' && hasLoadedAdminsRef.current) loadAdmins()
    }, [activeTab, loadAdmins])

    // Close whichever modal is open on Escape
    useEffect(() => {
        if (!showDeviceModal && !pairingModalDevice) return
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return
            setShowDeviceModal(false)
            setPairingModalDevice(null)
        }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
    }, [showDeviceModal, pairingModalDevice])

    // Overall stats
    const totalPatients = state.patients.length
    const activePatients = state.patients.filter(p => p.isActive).length
    const totalAlerts = state.alerts.length
    const unresolvedAlerts = state.alerts.filter(a => a.statusClass !== 'resolved').length
    const criticalAlerts = state.alerts.filter(a => a.severityClass === 'critical' && a.statusClass !== 'resolved').length
    const onlineDevicesCount = devices.filter(d => d.status === 'online').length
    const pairedDevicesCount = devices.filter(d => !!d.patientId).length

    // Device actions (Item 1)
    const handleAddDevice = async () => {
        if (!deviceForm.mac.trim()) {
            addToast('กรุณากรอก MAC Address ของไม้เท้า', 'error')
            return
        }
        const cleanMac = deviceForm.mac.trim().toUpperCase()
        if (!MAC_PATTERN.test(cleanMac)) {
            addToast('รูปแบบ MAC Address ไม่ถูกต้อง (ต้องเป็น XX:XX:XX:XX:XX:XX)', 'error')
            return
        }
        const existingByMac = devices.find(d => d.mac === cleanMac)
        if (existingByMac) {
            addToast(`MAC ${cleanMac} ถูกลงทะเบียนไว้แล้วเป็น "${existingByMac.name}" กรุณาแก้ไขรายการเดิมแทน`, 'error')
            return
        }
        const cleanId = deviceForm.id.trim() || `STK-${String(devices.length + 1).padStart(3, '0')}`
        const existingById = devices.find(d => d.id === cleanId)
        if (existingById) {
            addToast(`รหัสไม้เท้า ${cleanId} ถูกใช้กับ MAC ${existingById.mac} อยู่แล้ว กรุณาตั้งรหัสอื่น`, 'error')
            return
        }
        const newDevice: CaneDevice = {
            id: cleanId,
            name: deviceForm.name.trim() || `ไม้เท้า (${cleanMac.slice(-8)})`,
            mac: cleanMac,
            patientId: deviceForm.patientId || '',
            lastSeen: nowAsStoredTimestamp(),
            status: 'online',
            logCount: 0,
        }

        setSavingDevice(true)
        const saved = await saveDeviceToSheets({
            id: newDevice.id,
            mac: newDevice.mac,
            name: newDevice.name,
            patientId: newDevice.patientId,
            registeredAt: nowAsStoredTimestamp(),
        })
        setSavingDevice(false)

        if (!saved) {
            addToast('บันทึกไม้เท้าลงชีตไม่สำเร็จ กรุณาลองใหม่', 'error')
            return
        }

        setDevices(prev => [newDevice, ...prev.filter(d => d.mac !== cleanMac)])

        if (deviceForm.patientId) {
            const patient = state.patients.find(p => p.id === deviceForm.patientId)
            if (patient) {
                const updated = { ...patient, mac: cleanMac }
                dispatch({ type: 'UPDATE_PATIENT', payload: updated })
                savePatientToSheets(updated)
            }
        }

        addToast(`ลงทะเบียนไม้เท้า ${cleanMac} เรียบร้อย`, 'success')
        setShowDeviceModal(false)
        setDeviceForm({ id: '', name: '', mac: '', patientId: '' })
    }

    const handlePairDevice = async () => {
        if (!pairingModalDevice) return
        const targetPatient = state.patients.find(p => p.id === selectedPairPatientId)

        if (!targetPatient) {
            addToast('กรุณาเลือกผู้ป่วยที่ต้องการจับคู่', 'error')
            return
        }

        // Unpair previous patient if needed
        if (pairingModalDevice.patientId && pairingModalDevice.patientId !== targetPatient.id) {
            const prevPatient = state.patients.find(p => p.id === pairingModalDevice.patientId)
            if (prevPatient) {
                const unlinked = { ...prevPatient, mac: '' }
                dispatch({ type: 'UPDATE_PATIENT', payload: unlinked })
                savePatientToSheets(unlinked)
            }
        }

        const updatedPatient = { ...targetPatient, mac: pairingModalDevice.mac }
        dispatch({ type: 'UPDATE_PATIENT', payload: updatedPatient })
        await savePatientToSheets(updatedPatient)

        setDevices(prev => prev.map(d => d.mac === pairingModalDevice.mac ? { ...d, patientId: targetPatient.id } : d))
        addToast(`จับคู่ไม้เท้า ${pairingModalDevice.mac} กับผู้ป่วย ${targetPatient.name} สำเร็จ`, 'success')
        setPairingModalDevice(null)
        setSelectedPairPatientId('')
    }

    const handleUnpairDevice = async (device: CaneDevice) => {
        if (!device.patientId) return
        const patient = state.patients.find(p => p.id === device.patientId)
        if (patient) {
            const updated = { ...patient, mac: '' }
            dispatch({ type: 'UPDATE_PATIENT', payload: updated })
            await savePatientToSheets(updated)
        }
        setDevices(prev => prev.map(d => d.mac === device.mac ? { ...d, patientId: '' } : d))
        addToast(`ยกเลิกการจับคู่ไม้เท้า ${device.mac} แล้ว`, 'info')
    }

    const handleDeleteDevice = async (device: CaneDevice) => {
        setDeletingDeviceMac(device.mac)
        try {
            if (device.patientId) {
                const patient = state.patients.find(p => p.id === device.patientId)
                if (patient) {
                    const updated = { ...patient, mac: '' }
                    dispatch({ type: 'UPDATE_PATIENT', payload: updated })
                    await savePatientToSheets(updated)
                }
            }
            await deleteDeviceFromSheets(device.id || device.mac)
            setDevices(prev => prev.filter(d => d.mac !== device.mac))
            addToast(`ลบไม้เท้า ${device.mac} ออกจากระบบเรียบร้อย`, 'success')
        } finally {
            setDeletingDeviceMac(null)
            setConfirmDeleteDeviceMac(null)
        }
    }

    // Save Health Thresholds (Item 2)
    const handleSaveThresholds = () => {
        setSavingThresholds(true)
        const updatedSettings = {
            ...state.settings,
            heartRateThreshold: {
                min: Number(hrThresholds.min),
                max: Number(hrThresholds.max),
                criticalMax: Number(hrThresholds.criticalMax),
            },
            temperatureThreshold: {
                min: Number(tempThresholds.min),
                max: Number(tempThresholds.max),
                criticalHigh: Number(tempThresholds.criticalHigh),
            },
        }
        dispatch({ type: 'UPDATE_SETTINGS', payload: updatedSettings })
        setTimeout(() => {
            setSavingThresholds(false)
            addToast('บันทึกเกณฑ์สุขภาพกลางของระบบเรียบร้อย', 'success')
        }, 300)
    }

    const handleResetThresholds = () => {
        setHrThresholds({ min: 50, max: 110, criticalMax: 130 })
        setTempThresholds({ min: 35.5, max: 37.5, criticalHigh: 38.5 })
        addToast('คืนค่ามาตรฐานทางการแพทย์เรียบร้อย (กดบันทึกเพื่อใช้งาน)', 'info')
    }

    // System Maintenance actions (Item 6)
    const handleSaveDataRetention = () => {
        setSavingRetention(true)
        dispatch({
            type: 'UPDATE_SETTINGS',
            payload: { ...state.settings, dataRetentionDays: Number(dataRetentionDays) }
        })
        setTimeout(() => {
            setSavingRetention(false)
            addToast(`ตั้งค่าเก็บ Log ย้อนหลัง ${dataRetentionDays} วัน เรียบร้อย`, 'success')
        }, 300)
    }

    const handleTestConnection = async () => {
        setTestingConnection(true)
        const res = await testSheetsConnection()
        setConnectionResult(res)
        setTestingConnection(false)
        if (res.success) {
            addToast(`เชื่อมต่อ Google Sheets สำเร็จ (${res.latencyMs}ms)`, 'success')
        } else {
            addToast(`เชื่อมต่อไม่สำเร็จ: ${res.error || 'Network error'}`, 'error')
        }
    }

    const handleForceSync = async () => {
        setForceSyncing(true)
        try {
            const [rows, remotePatients, remoteAlerts] = await Promise.all([
                fetchBleRows(dataRetentionDays),
                fetchPatientsFromSheets(),
                fetchAlertsFromSheets(),
            ])
            if (rows && Array.isArray(rows)) {
                dispatch({
                    type: 'SYNC_DATA_ROWS',
                    payload: { rows, remotePatients: remotePatients || [], remoteAlerts: remoteAlerts || [] }
                })
                addToast('ซิงค์ข้อมูลล่าสุดจาก Google Sheets สำเร็จ', 'success')
                await loadRealDevices()
            }
        } catch {
            addToast('เกิดข้อผิดพลาดในการซิงค์ข้อมูล', 'error')
        } finally {
            setForceSyncing(false)
        }
    }

    const handleClearCache = () => {
        if (confirm('คุณต้องการล้างแคชข้อมูลจำลองในเครื่องใช่หรือไม่? (ระบบจะโหลดข้อมูลใหม่จากชีต)')) {
            localStorage.removeItem('phayungrak_data')
            window.location.reload()
        }
    }

    // Admins CRUD
    const handleSaveAdmin = async () => {
        if (!formData.name.trim() || !formData.email.trim()) {
            addToast('กรุณากรอกชื่อและอีเมล', 'error')
            return
        }
        if (!isEditing && !formData.password.trim()) {
            addToast('กรุณากรอกรหัสผ่านสำหรับ admin ใหม่', 'error')
            return
        }
        setSavingAdmin(true)
        const payload = {
            id: formData.id || formData.email,
            name: formData.name.trim(),
            email: formData.email.trim(),
            role: formData.role,
            status: formData.status,
            ...(formData.password.trim() ? { password: formData.password.trim() } : {}),
        }
        await saveAdminAccount(payload)
        addToast(isEditing ? 'แก้ไขข้อมูลบัญชีเรียบร้อย' : 'เพิ่มบัญชีใหม่เรียบร้อย', 'success')
        setShowForm(false)
        setSavingAdmin(false)
        await loadAdmins()
    }

    const handleDeleteAdmin = async (admin: AdminAccount) => {
        if (admin.email?.toLowerCase() === state.settings.adminProfile?.email?.toLowerCase()) {
            addToast('ไม่สามารถลบบัญชีของตัวเองได้ กรุณาให้แอดมินท่านอื่นดำเนินการแทน', 'error')
            setConfirmDeleteId(null)
            return
        }
        setDeletingId(admin.id)
        await deleteAdminAccount(admin.id)
        setAdmins(prev => prev.filter(a => a.id !== admin.id && a.email !== admin.id))
        setConfirmDeleteId(null)
        setDeletingId(null)
        addToast('ลบบัญชี Admin เรียบร้อย', 'success')
    }

    // Filtered devices
    const filteredDevices = useMemo(() => {
        return devices.filter(d => {
            const matchSearch = deviceSearch === '' ||
                d.id.toLowerCase().includes(deviceSearch.toLowerCase()) ||
                d.mac.toLowerCase().includes(deviceSearch.toLowerCase()) ||
                d.name.toLowerCase().includes(deviceSearch.toLowerCase()) ||
                (d.patientId && (state.patients.find(p => p.id === d.patientId)?.name.toLowerCase().includes(deviceSearch.toLowerCase())))

            const matchFilter =
                deviceFilter === 'all' ? true :
                    deviceFilter === 'online' ? d.status === 'online' :
                        deviceFilter === 'offline' ? d.status === 'offline' :
                            deviceFilter === 'unpaired' ? !d.patientId : true

            return matchSearch && matchFilter
        })
    }, [devices, deviceSearch, deviceFilter, state.patients])

    // Filtered Alerts
    const filteredAlerts = useMemo(() => {
        return state.alerts
            .filter(a => {
                const matchSearch = logSearch === '' ||
                    a.patientName.toLowerCase().includes(logSearch.toLowerCase()) ||
                    a.type.toLowerCase().includes(logSearch.toLowerCase()) ||
                    a.id.toLowerCase().includes(logSearch.toLowerCase())
                const matchFilter =
                    logFilter === 'all' ? true :
                        logFilter === 'critical' ? a.severityClass === 'critical' :
                            logFilter === 'warning' ? a.severityClass === 'warning' :
                                logFilter === 'resolved' ? a.statusClass === 'resolved' : true
                return matchSearch && matchFilter
            })
            .sort((a, b) => {
                let cmp = 0
                if (logSortField === 'timestamp') {
                    cmp = new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
                } else if (logSortField === 'severityClass') {
                    const order: Record<string, number> = { critical: 0, warning: 1, info: 2 }
                    cmp = (order[a.severityClass] ?? 3) - (order[b.severityClass] ?? 3)
                } else if (logSortField === 'statusClass') {
                    const order: Record<string, number> = { unresolved: 0, pending: 1, resolved: 2 }
                    cmp = (order[a.statusClass] ?? 3) - (order[b.statusClass] ?? 3)
                }
                return logSortDir === 'asc' ? cmp : -cmp
            })
    }, [state.alerts, logSearch, logFilter, logSortField, logSortDir])

    const logTotalPages = Math.max(1, Math.ceil(filteredAlerts.length / logPageSize))
    const paginatedAlerts = filteredAlerts.slice((logPage - 1) * logPageSize, logPage * logPageSize)

    useEffect(() => {
        setLogPage(1)
    }, [logSearch, logFilter, logPageSize])

    // Clamp separately from the reset above so a background sync that shrinks the alert
    // list (not a search/filter change) can't leave logPage pointing past the last page
    useEffect(() => {
        setLogPage(p => Math.min(p, logTotalPages))
    }, [logTotalPages])

    const toggleLogSort = (field: 'timestamp' | 'severityClass' | 'statusClass') => {
        if (logSortField === field) {
            setLogSortDir(dir => dir === 'asc' ? 'desc' : 'asc')
        } else {
            setLogSortField(field)
            setLogSortDir('asc')
        }
    }

    const exportAlertLogsCSV = () => {
        const headers = ['ID,วัน-เวลา,ผู้ป่วย,ประเภทการแจ้งเตือน,ระดับความรุนแรง,สถานะ,ผู้จัดการเคส']
        const rows = filteredAlerts.map(a =>
            [a.id, formatDate(a.timestamp), a.patientName, a.type, a.severity, a.status, getLastHandler(a) || '']
                .map(csvField).join(',')
        )
        const csv = [...headers, ...rows].join('\n')
        const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' })
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = `alert_logs_${new Date().toISOString().slice(0, 10)}.csv`
        link.click()
        URL.revokeObjectURL(url)
        addToast('ดาวน์โหลด CSV ประวัติแจ้งเตือนสำเร็จ', 'success')
    }

    const maskUrl = (url: string) => {
        if (!url || url.length <= 50) return url
        return `${url.slice(0, 40)}…${url.slice(-10)}`
    }

    const getLastHandler = (alert: typeof state.alerts[number]) => {
        for (let i = alert.notes.length - 1; i >= 0; i--) {
            if (alert.notes[i].by) return alert.notes[i].by
        }
        return null
    }

    const formatDate = (iso: string) => {
        if (!iso) return '-'
        try {
            return new Intl.DateTimeFormat('th-TH', {
                dateStyle: 'short',
                timeStyle: 'short',
                timeZone: 'Asia/Bangkok',
            }).format(parseDate(iso))
        } catch {
            return iso
        }
    }

    return (
        <div className="space-y-6 pb-12">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                    <div className="flex items-center gap-2 mb-1">
                        <span className="p-2 rounded-xl bg-purple-100 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400">
                            <ShieldCheck size={24} />
                        </span>
                        <h1 className="text-2xl font-bold text-gray-800 dark:text-gray-100">
                            ศูนย์ควบคุมผู้ดูแลระบบ (Admin Panel)
                        </h1>
                    </div>
                    <p className="text-sm text-gray-500 dark:text-gray-400">
                        จัดการไม้เท้าอัจฉริยะจริง, บัญชีแอดมิน, เกณฑ์แจ้งเตือนสุขภาพ และฐานข้อมูลระบบ
                    </p>
                </div>
            </div>

            {/* Navigation Tabs */}
            <div className="flex gap-1.5 p-1.5 rounded-2xl bg-slate-100 dark:bg-slate-800/80 w-fit overflow-x-auto max-w-full">
                {[
                    { id: 'overview', label: 'ภาพรวมระบบ', icon: LayoutDashboard },
                    { id: 'devices', label: 'จัดการไม้เท้า', icon: Radio, badge: devices.length },
                    { id: 'admins', label: 'จัดการบัญชี', icon: Users, badge: admins.length || undefined },
                    { id: 'thresholds', label: 'เกณฑ์สุขภาพ', icon: Activity },
                    { id: 'system', label: 'ฐานข้อมูล & ระบบ', icon: Database },
                    { id: 'logs', label: 'ประวัติแจ้งเตือน', icon: Bell, badge: unresolvedAlerts > 0 ? unresolvedAlerts : undefined, badgeColor: 'bg-red-500 text-white' },
                ].map(tab => {
                    const Icon = tab.icon
                    const isActive = activeTab === tab.id
                    return (
                        <button
                            key={tab.id}
                            id={`tab-${tab.id}`}
                            onClick={() => setActiveTab(tab.id as Tab)}
                            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all shrink-0 ${
                                isActive
                                    ? 'bg-white dark:bg-slate-700 text-purple-700 dark:text-purple-300 shadow-sm'
                                    : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
                            }`}
                        >
                            <Icon size={16} />
                            <span>{tab.label}</span>
                            {tab.badge !== undefined && (
                                <span className={`text-[11px] font-bold px-1.5 py-0.5 rounded-full ${
                                    tab.badgeColor || (isActive ? 'bg-purple-100 text-purple-700 dark:bg-purple-900/60 dark:text-purple-300' : 'bg-gray-200 dark:bg-slate-600 text-gray-700 dark:text-gray-300')
                                }`}>
                                    {tab.badge}
                                </span>
                            )}
                        </button>
                    )
                })}
            </div>

            {/* TAB 1: OVERVIEW */}
            {activeTab === 'overview' && (
                <div className="space-y-6">
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                        <div className="glass-panel p-5 rounded-2xl shadow-md dark:shadow-none">
                            <div className="flex items-center justify-between mb-3">
                                <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase">ผู้ป่วยในระบบ</span>
                                <span className="p-2 rounded-xl bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400">
                                    <Users size={18} />
                                </span>
                            </div>
                            <p className="text-3xl font-bold text-gray-800 dark:text-gray-100 tabular-nums">{totalPatients.toLocaleString()}</p>
                            <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium mt-1 flex items-center gap-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                                เปิดใช้งาน {activePatients} ราย
                            </p>
                        </div>

                        <div className="glass-panel p-5 rounded-2xl shadow-md dark:shadow-none">
                            <div className="flex items-center justify-between mb-3">
                                <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase">ไม้เท้าทั้งหมด</span>
                                <span className="p-2 rounded-xl bg-purple-100 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400">
                                    <Radio size={18} />
                                </span>
                            </div>
                            <p className="text-3xl font-bold text-gray-800 dark:text-gray-100 tabular-nums">{devices.length.toLocaleString()}</p>
                            <p className="text-xs text-purple-600 dark:text-purple-400 font-medium mt-1 flex items-center gap-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-purple-500 shrink-0" />
                                จับคู่แล้ว {pairedDevicesCount} เครื่อง (ออนไลน์ {onlineDevicesCount})
                            </p>
                        </div>

                        <div className={`glass-panel p-5 rounded-2xl shadow-md dark:shadow-none transition-colors ${criticalAlerts > 0 ? 'bg-red-50/60 dark:bg-red-950/20 ring-1 ring-red-200 dark:ring-red-900/50' : ''}`}>
                            <div className="flex items-center justify-between mb-3">
                                <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase">แจ้งเตือนวิกฤต</span>
                                <span className={`p-2 rounded-xl ${criticalAlerts > 0 ? 'bg-red-100 dark:bg-red-900/40 text-red-600 dark:text-red-400' : 'bg-gray-100 dark:bg-slate-800 text-gray-400 dark:text-gray-500'}`}>
                                    <AlertTriangle size={18} />
                                </span>
                            </div>
                            <p className={`text-3xl font-bold tabular-nums ${criticalAlerts > 0 ? 'text-red-600 dark:text-red-400' : 'text-gray-800 dark:text-gray-100'}`}>
                                {criticalAlerts.toLocaleString()}
                            </p>
                            <p className={`text-xs font-medium mt-1 flex items-center gap-1.5 ${criticalAlerts > 0 ? 'text-red-500' : 'text-gray-400'}`}>
                                {criticalAlerts > 0 && <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse shrink-0" />}
                                {criticalAlerts > 0 ? 'รอการดูแลฉุกเฉิน' : 'ไม่มีรายการวิกฤตค้างอยู่'}
                            </p>
                        </div>

                        <div className="glass-panel p-5 rounded-2xl shadow-md dark:shadow-none">
                            <div className="flex items-center justify-between mb-3">
                                <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase">สถานะฐานข้อมูล</span>
                                <span className={`p-2 rounded-xl ${
                                    connectionResult === null
                                        ? 'bg-gray-100 dark:bg-slate-800 text-gray-400 dark:text-gray-500'
                                        : connectionResult.success
                                            ? 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400'
                                            : 'bg-red-100 dark:bg-red-900/40 text-red-600 dark:text-red-400'
                                }`}>
                                    <Database size={18} />
                                </span>
                            </div>
                            {connectionResult === null ? (
                                <p className="text-xl font-bold text-gray-400 dark:text-gray-500 flex items-center gap-1.5">
                                    <Server size={18} /> ยังไม่ได้ทดสอบ
                                </p>
                            ) : connectionResult.success ? (
                                <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                                    <CheckCircle2 size={18} /> เชื่อมต่อปกติ
                                </p>
                            ) : (
                                <p className="text-xl font-bold text-red-600 dark:text-red-400 flex items-center gap-1.5">
                                    <XCircle size={18} /> เชื่อมต่อล้มเหลว
                                </p>
                            )}
                            <p className="text-xs text-gray-400 mt-1 flex items-center gap-1.5" title={connectionResult && !connectionResult.success ? connectionResult.error : undefined}>
                                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                    connectionResult === null
                                        ? 'bg-gray-400 dark:bg-gray-500'
                                        : connectionResult.success
                                            ? 'bg-emerald-500'
                                            : 'bg-red-500'
                                }`} />
                                <span className="truncate">
                                    {connectionResult && !connectionResult.success
                                        ? (connectionResult.error || 'ตรวจสอบการเชื่อมต่อในแท็บฐานข้อมูล & ระบบ')
                                        : `เก็บข้อมูลย้อนหลัง ${dataRetentionDays} วัน`}
                                </span>
                            </p>
                        </div>
                    </div>

                    {/* Quick navigation cards */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div
                            onClick={() => setActiveTab('devices')}
                            className="glass-panel p-5 rounded-2xl cursor-pointer hover:border-purple-300 hover:shadow-lg hover:-translate-y-0.5 transition-all group"
                        >
                            <div className="flex items-center gap-3 mb-2">
                                <div className="p-2.5 rounded-xl bg-purple-100 dark:bg-purple-900/30 text-purple-600 group-hover:scale-105 transition-transform">
                                    <Radio size={22} />
                                </div>
                                <div>
                                    <h3 className="font-bold text-gray-800 dark:text-gray-200">จัดการไม้เท้าอัจฉริยะ</h3>
                                    <p className="text-xs text-gray-400">อุปกรณ์ที่ลงทะเบียนใน Sheet Devices</p>
                                </div>
                            </div>
                            <span className="text-xs text-purple-600 dark:text-purple-400 font-semibold flex items-center gap-1 mt-3">
                                ดูไม้เท้าทั้งหมด {devices.length} เครื่อง →
                            </span>
                        </div>

                        <div
                            onClick={() => setActiveTab('thresholds')}
                            className="glass-panel p-5 rounded-2xl cursor-pointer hover:border-indigo-300 hover:shadow-lg hover:-translate-y-0.5 transition-all group"
                        >
                            <div className="flex items-center gap-3 mb-2">
                                <div className="p-2.5 rounded-xl bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 group-hover:scale-105 transition-transform">
                                    <Activity size={22} />
                                </div>
                                <div>
                                    <h3 className="font-bold text-gray-800 dark:text-gray-200">เกณฑ์สุขภาพส่วนกลาง</h3>
                                    <p className="text-xs text-gray-400">ตั้งค่า BPM และอุณหภูมิวิกฤต</p>
                                </div>
                            </div>
                            <span className="text-xs text-indigo-600 dark:text-indigo-400 font-semibold flex items-center gap-1 mt-3">
                                ปรับแต่งเกณฑ์เตือนภัย →
                            </span>
                        </div>

                        <div
                            onClick={() => setActiveTab('system')}
                            className="glass-panel p-5 rounded-2xl cursor-pointer hover:border-emerald-300 hover:shadow-lg hover:-translate-y-0.5 transition-all group"
                        >
                            <div className="flex items-center gap-3 mb-2">
                                <div className="p-2.5 rounded-xl bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 group-hover:scale-105 transition-transform">
                                    <Database size={22} />
                                </div>
                                <div>
                                    <h3 className="font-bold text-gray-800 dark:text-gray-200">ระบบ & Google Sheets</h3>
                                    <p className="text-xs text-gray-400">ทดสอบ Latency, ซิงค์ข้อมูล, Retention</p>
                                </div>
                            </div>
                            <span className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1 mt-3">
                                ตรวจสอบการเชื่อมต่อ →
                            </span>
                        </div>
                    </div>
                </div>
            )}

            {/* TAB 2: SMART WALKING STICKS (REAL DATA - NO BATTERY) */}
            {activeTab === 'devices' && (
                <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3 flex-1 max-w-md">
                            <div className="relative flex-1">
                                <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                                <input
                                    type="text"
                                    placeholder="ค้นหารหัสไม้เท้า, MAC, หรือชื่อผู้ป่วย..."
                                    value={deviceSearch}
                                    onChange={e => setDeviceSearch(e.target.value)}
                                    className="w-full pl-9 pr-4 py-2 rounded-xl text-sm border border-gray-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/80 text-gray-700 dark:text-gray-200 focus:outline-none focus:ring-2 focus:ring-purple-500/20"
                                />
                            </div>
                            <select
                                value={deviceFilter}
                                onChange={e => setDeviceFilter(e.target.value as any)}
                                className="px-3 py-2 rounded-xl text-sm border border-gray-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/80 text-gray-700 dark:text-gray-200 focus:outline-none"
                            >
                                <option value="all">ทั้งหมด</option>
                                <option value="online">ออนไลน์</option>
                                <option value="offline">ออฟไลน์</option>
                                <option value="unpaired">ยังไม่ผูกผู้ป่วย</option>
                            </select>
                        </div>

                        <div className="flex items-center gap-2">
                            <button
                                onClick={loadRealDevices}
                                disabled={loadingDevices}
                                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-700 dark:text-gray-200 text-xs font-semibold hover:bg-gray-50 transition-colors disabled:opacity-50"
                                title="โหลดข้อมูลไม้เท้าจากชีตใหม่"
                            >
                                <RefreshCw size={13} className={loadingDevices ? 'animate-spin' : ''} />
                                รีเฟรชข้อมูลชีต
                            </button>
                            <button
                                id="btn-add-device"
                                onClick={() => {
                                    setDeviceForm({ id: `STK-${String(devices.length + 1).padStart(3, '0')}`, name: `ไม้เท้า #${devices.length + 1}`, mac: '', patientId: '' })
                                    setShowDeviceModal(true)
                                }}
                                className="flex items-center gap-2 px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-sm font-semibold transition-colors shadow-sm self-start sm:self-auto"
                            >
                                <Plus size={16} />
                                เพิ่ม MAC ใหม่
                            </button>
                        </div>
                    </div>

                    {/* Notice bar */}
                    {devicesLoadError ? (
                        <div className="p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/40 rounded-xl text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-3">
                            <span className="flex items-center gap-1.5">
                                <XCircle size={14} />
                                <strong>โหลดรายการไม้เท้าไม่สำเร็จ</strong> ตรวจสอบการเชื่อมต่อ Google Sheets แล้วลองรีเฟรชอีกครั้ง
                            </span>
                            <button
                                onClick={loadRealDevices}
                                className="shrink-0 px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-semibold"
                            >
                                ลองใหม่
                            </button>
                        </div>
                    ) : (
                        <div className="p-3 bg-purple-50 dark:bg-purple-900/20 border border-purple-200 dark:border-purple-800/40 rounded-xl text-xs text-purple-700 dark:text-purple-300 flex items-center justify-between">
                            <span>
                                📡 <strong>ไม้เท้าที่ลงทะเบียนในระบบ {devices.length} เครื่อง</strong> (จาก Sheet Devices — สถานะออนไลน์/ออฟไลน์อ้างอิงจาก Sheet Logs)
                            </span>
                            <span className="text-[11px] text-purple-600 dark:text-purple-400">
                                จับคู่แล้ว {pairedDevicesCount} / ออนไลน์ {onlineDevicesCount}
                            </span>
                        </div>
                    )}

                    {/* Device Table (NO BATTERY COLUMN) */}
                    <div className="glass-panel rounded-2xl overflow-hidden">
                        {loadingDevices ? (
                            <div className="flex items-center justify-center py-16 gap-3 text-gray-400">
                                <RefreshCw size={20} className="animate-spin" />
                                <span>กำลังโหลดไม้เท้าที่ลงทะเบียนจาก Google Sheets...</span>
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm">
                                    <thead>
                                        <tr className="border-b border-gray-100 dark:border-slate-800 bg-gray-50/60 dark:bg-slate-800/40">
                                            <th scope="col" className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">รหัสไม้เท้า / ชื่อ</th>
                                            <th scope="col" className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">MAC Address (ฮาร์ดแวร์)</th>
                                            <th scope="col" className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">ผู้ป่วยที่ผูกอยู่ (Sheet Patients)</th>
                                            <th scope="col" className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">สถานะการเชื่อมต่อ</th>
                                            <th scope="col" className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">ข้อมูลที่ส่ง (Logs)</th>
                                            <th scope="col" className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">สัญญาณล่าสุด</th>
                                            <th scope="col" className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase text-right">การจัดการ</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {filteredDevices.length === 0 ? (
                                            <tr>
                                                <td colSpan={7} className="text-center py-12 text-gray-400">
                                                    {devices.length === 0
                                                        ? 'ยังไม่มีไม้เท้าลงทะเบียนในระบบ กด "เพิ่ม MAC ใหม่" เพื่อเริ่มต้น'
                                                        : 'ไม่พบไม้เท้าที่ตรงกับคำค้นหาหรือตัวกรองที่เลือก'}
                                                </td>
                                            </tr>
                                        ) : (
                                            filteredDevices.map(device => {
                                                const pairedPatient = state.patients.find(
                                                    p => p.id === device.patientId || (p.mac && p.mac.trim().toUpperCase() === device.mac)
                                                )
                                                return (
                                                    <tr key={device.mac} className="border-b border-gray-50 dark:border-slate-800/60 hover:bg-gray-50/50 dark:hover:bg-slate-800/30 transition-colors">
                                                        <td className="px-5 py-3.5">
                                                            <div className="flex items-center gap-3">
                                                                <div className="w-8 h-8 rounded-xl bg-purple-100 dark:bg-purple-900/40 text-purple-600 dark:text-purple-300 flex items-center justify-center font-bold text-xs">
                                                                    🦯
                                                                </div>
                                                                <div>
                                                                    <p className="font-bold text-gray-800 dark:text-gray-100">{device.id}</p>
                                                                    <p className="text-xs text-gray-400">{device.name}</p>
                                                                </div>
                                                            </div>
                                                        </td>
                                                        <td className="px-4 py-3.5">
                                                            <code className="text-xs font-mono font-bold bg-gray-100 dark:bg-slate-800 px-2 py-1 rounded text-slate-700 dark:text-slate-300">
                                                                {device.mac}
                                                            </code>
                                                        </td>
                                                        <td className="px-4 py-3.5">
                                                            {pairedPatient ? (
                                                                <div className="flex items-center gap-2">
                                                                    <span className="w-2 h-2 rounded-full bg-indigo-500" />
                                                                    <span className="font-semibold text-gray-800 dark:text-gray-200">{pairedPatient.name}</span>
                                                                    <span className="text-xs text-gray-400">({pairedPatient.id})</span>
                                                                </div>
                                                            ) : (
                                                                <span className="text-xs text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 px-2 py-0.5 rounded-full font-medium">
                                                                    ⚪ ยังไม่ได้ผูกผู้ป่วย (Standby)
                                                                </span>
                                                            )}
                                                        </td>
                                                        <td className="px-4 py-3.5">
                                                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold ${
                                                                device.status === 'online'
                                                                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                                                                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                                                            }`}>
                                                                <span className={`w-1.5 h-1.5 rounded-full ${device.status === 'online' ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`} />
                                                                {device.status === 'online' ? 'ออนไลน์' : 'ออฟไลน์'}
                                                            </span>
                                                        </td>
                                                        <td className="px-4 py-3.5">
                                                            <span className="inline-flex items-center gap-1 text-xs font-mono font-semibold text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md">
                                                                <FileText size={11} />
                                                                {device.logCount?.toLocaleString() || 0} แถว
                                                            </span>
                                                        </td>
                                                        <td className="px-4 py-3.5 text-xs text-gray-400">
                                                            {formatDate(device.lastSeen)}
                                                        </td>
                                                        <td className="px-4 py-3.5 text-right">
                                                            <div className="flex items-center justify-end gap-1.5">
                                                                {confirmDeleteDeviceMac === device.mac ? (
                                                                    <div className="flex items-center gap-1.5">
                                                                        <span className="text-xs text-gray-500">ลบไม้เท้านี้?</span>
                                                                        <button
                                                                            onClick={() => handleDeleteDevice(device)}
                                                                            disabled={deletingDeviceMac === device.mac}
                                                                            className="flex items-center gap-1 px-2 py-1 rounded bg-red-600 text-white text-xs font-semibold disabled:opacity-60"
                                                                        >
                                                                            {deletingDeviceMac === device.mac ? <RefreshCw size={12} className="animate-spin" /> : null}
                                                                            ลบ
                                                                        </button>
                                                                        <button
                                                                            onClick={() => setConfirmDeleteDeviceMac(null)}
                                                                            aria-label="ยกเลิกการลบ"
                                                                            className="p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-700 rounded"
                                                                        >
                                                                            <X size={12} />
                                                                        </button>
                                                                    </div>
                                                                ) : (
                                                                    <>
                                                                        {device.patientId || pairedPatient ? (
                                                                            <button
                                                                                onClick={() => handleUnpairDevice({ ...device, patientId: pairedPatient ? pairedPatient.id : device.patientId })}
                                                                                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-900/20 transition-colors"
                                                                                title="ยกเลิกการผูก"
                                                                            >
                                                                                <Unlink size={13} />
                                                                                ปลดผูก
                                                                            </button>
                                                                        ) : null}
                                                                        <button
                                                                            onClick={() => {
                                                                                setPairingModalDevice(device)
                                                                                setSelectedPairPatientId(device.patientId || (pairedPatient ? pairedPatient.id : (state.patients[0]?.id || '')))
                                                                            }}
                                                                            disabled={state.patients.length === 0}
                                                                            title={state.patients.length === 0 ? 'ยังไม่มีผู้ป่วยในระบบให้จับคู่' : undefined}
                                                                            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                                                        >
                                                                            <Link2 size={13} />
                                                                            {device.patientId || pairedPatient ? 'เปลี่ยนผู้ป่วย' : 'จับคู่ผู้ป่วย'}
                                                                        </button>
                                                                        <button
                                                                            onClick={() => setConfirmDeleteDeviceMac(device.mac)}
                                                                            aria-label={`ลบไม้เท้า ${device.id}`}
                                                                            className="p-1.5 rounded-lg text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                                                                            title="ลบไม้เท้านี้ออกจากระบบ"
                                                                        >
                                                                            <Trash2 size={14} />
                                                                        </button>
                                                                    </>
                                                                )}
                                                            </div>
                                                        </td>
                                                    </tr>
                                                )
                                            })
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>

                    {/* Modal: ลงทะเบียนไม้เท้าใหม่ */}
                    <AnimatePresence>
                        {showDeviceModal && (
                            <div
                                className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm"
                                onClick={() => setShowDeviceModal(false)}
                            >
                                <motion.div
                                    initial={{ opacity: 0, scale: 0.95 }}
                                    animate={{ opacity: 1, scale: 1 }}
                                    exit={{ opacity: 0, scale: 0.95 }}
                                    role="dialog"
                                    aria-modal="true"
                                    aria-labelledby="add-device-modal-title"
                                    onClick={e => e.stopPropagation()}
                                    className="bg-white dark:bg-slate-800 rounded-3xl p-6 shadow-2xl border border-gray-100 dark:border-slate-700 w-full max-w-md"
                                >
                                    <div className="flex items-center justify-between mb-5">
                                        <h3 id="add-device-modal-title" className="text-lg font-bold text-gray-800 dark:text-gray-100 flex items-center gap-2">
                                            🦯 เพิ่ม MAC ไม้เท้าใหม่
                                        </h3>
                                        <button onClick={() => setShowDeviceModal(false)} aria-label="ปิดหน้าต่าง" className="p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-700 rounded-xl">
                                            <X size={18} />
                                        </button>
                                    </div>
                                    <div className="space-y-4">
                                        <div>
                                            <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">MAC Address ของบอร์ดไม้เท้า (จำเป็น)</label>
                                            <input
                                                type="text"
                                                value={deviceForm.mac}
                                                onChange={e => setDeviceForm(f => ({ ...f, mac: e.target.value }))}
                                                placeholder="เช่น 20:E7:C8:68:B7:BE"
                                                className="w-full px-3.5 py-2.5 font-mono rounded-xl border border-gray-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/80 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500/30"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">รหัสไม้เท้า (Device ID)</label>
                                            <input
                                                type="text"
                                                value={deviceForm.id}
                                                onChange={e => setDeviceForm(f => ({ ...f, id: e.target.value }))}
                                                placeholder="เช่น STK-003"
                                                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/80 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500/30"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">ชื่อเรียกไม้เท้า</label>
                                            <input
                                                type="text"
                                                value={deviceForm.name}
                                                onChange={e => setDeviceForm(f => ({ ...f, name: e.target.value }))}
                                                placeholder="เช่น ไม้เท้าประจำห้อง 201"
                                                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/80 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500/30"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">ผูกกับผู้ป่วยทันที (ไม่บังคับ)</label>
                                            <select
                                                value={deviceForm.patientId}
                                                onChange={e => setDeviceForm(f => ({ ...f, patientId: e.target.value }))}
                                                className="w-full px-3 py-2.5 rounded-xl border border-gray-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/80 text-sm focus:outline-none"
                                            >
                                                <option value="">-- ยังไม่ผูกผู้ป่วย (Standby) --</option>
                                                {state.patients.map(p => (
                                                    <option key={p.id} value={p.id}>
                                                        {p.name} ({p.id}) {p.mac ? `[ปัจจุบันผูก ${p.mac}]` : ''}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                    </div>
                                    <div className="flex gap-2 justify-end mt-6">
                                        <button onClick={() => setShowDeviceModal(false)} className="px-4 py-2 rounded-xl text-sm text-gray-500 hover:bg-gray-100 dark:hover:bg-slate-700">
                                            ยกเลิก
                                        </button>
                                        <button
                                            onClick={handleAddDevice}
                                            disabled={savingDevice}
                                            className="px-5 py-2 bg-purple-600 hover:bg-purple-700 text-white font-semibold rounded-xl text-sm shadow-sm disabled:opacity-60"
                                        >
                                            {savingDevice ? 'กำลังบันทึก...' : 'บันทึก'}
                                        </button>
                                    </div>
                                </motion.div>
                            </div>
                        )}
                    </AnimatePresence>

                    {/* Modal: จับคู่ผู้ป่วย */}
                    <AnimatePresence>
                        {pairingModalDevice && (
                            <div
                                className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm"
                                onClick={() => setPairingModalDevice(null)}
                            >
                                <motion.div
                                    initial={{ opacity: 0, scale: 0.95 }}
                                    animate={{ opacity: 1, scale: 1 }}
                                    exit={{ opacity: 0, scale: 0.95 }}
                                    role="dialog"
                                    aria-modal="true"
                                    aria-labelledby="pair-device-modal-title"
                                    onClick={e => e.stopPropagation()}
                                    className="bg-white dark:bg-slate-800 rounded-3xl p-6 shadow-2xl border border-gray-100 dark:border-slate-700 w-full max-w-md"
                                >
                                    <div className="flex items-center justify-between mb-4">
                                        <h3 id="pair-device-modal-title" className="text-lg font-bold text-gray-800 dark:text-gray-100 flex items-center gap-2">
                                            <Link2 size={20} className="text-indigo-600" />
                                            จับคู่ไม้เท้า: {pairingModalDevice.mac}
                                        </h3>
                                        <button onClick={() => setPairingModalDevice(null)} aria-label="ปิดหน้าต่าง" className="p-1 text-gray-400 hover:bg-gray-100 rounded-xl">
                                            <X size={18} />
                                        </button>
                                    </div>
                                    <p className="text-xs text-gray-500 mb-4">
                                        เลือกผู้ป่วยที่คุณต้องการผูกกับไม้เท้ารหัส <span className="font-bold text-gray-700 dark:text-gray-300">{pairingModalDevice.mac}</span>
                                    </p>
                                    {state.patients.length === 0 ? (
                                        <p className="text-xs text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 rounded-xl p-3">
                                            ยังไม่มีผู้ป่วยในระบบให้จับคู่ กรุณาเพิ่มผู้ป่วยก่อน
                                        </p>
                                    ) : (
                                        <div>
                                            <label className="block text-xs font-semibold text-gray-500 uppercase mb-2">รายชื่อผู้ป่วย (Sheet Patients)</label>
                                            <select
                                                value={selectedPairPatientId}
                                                onChange={e => setSelectedPairPatientId(e.target.value)}
                                                className="w-full px-3.5 py-3 rounded-xl border border-gray-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/80 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                                            >
                                                {state.patients.map(p => (
                                                    <option key={p.id} value={p.id}>
                                                        {p.name} — อายุ {p.age} ปี ({p.id}) {p.mac ? `[ผูก ${p.mac}]` : '[ยังไม่มีไม้เท้า]'}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                    )}
                                    <div className="flex gap-2 justify-end mt-6">
                                        <button onClick={() => setPairingModalDevice(null)} className="px-4 py-2 text-sm text-gray-500 hover:bg-gray-100 rounded-xl">
                                            ยกเลิก
                                        </button>
                                        <button
                                            onClick={handlePairDevice}
                                            disabled={state.patients.length === 0}
                                            className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl text-sm shadow-sm disabled:opacity-60 disabled:cursor-not-allowed"
                                        >
                                            ยืนยันและบันทึกลงชีต
                                        </button>
                                    </div>
                                </motion.div>
                            </div>
                        )}
                    </AnimatePresence>
                </div>
            )}

            {/* TAB 3: ADMINS */}
            {activeTab === 'admins' && (
                <div className="space-y-4">
                    <div className="flex justify-between items-center">
                        <p className="text-sm text-gray-500">
                            จัดการสิทธิ์และบัญชีเจ้าหน้าที่ที่สามารถเข้าถึงระบบได้ (Sheet admin_accounts)
                        </p>
                        <button
                            id="btn-add-admin"
                            onClick={() => {
                                setFormData(emptyForm)
                                setIsEditing(false)
                                setShowForm(true)
                            }}
                            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-semibold transition-colors shadow-sm"
                        >
                            <Plus size={16} />
                            เพิ่มบัญชีใหม่
                        </button>
                    </div>

                    {/* Admin Form Modal */}
                    <AnimatePresence>
                        {showForm && (
                            <motion.div
                                initial={{ opacity: 0, y: -10 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -10 }}
                                className="glass-panel rounded-2xl p-6 border-indigo-200 dark:border-indigo-800/40"
                            >
                                <div className="flex items-center justify-between mb-4">
                                    <h3 className="font-bold text-gray-800 dark:text-gray-100 flex items-center gap-2">
                                        <Shield size={18} className="text-indigo-600" />
                                        {isEditing ? 'แก้ไขข้อมูลบัญชี' : 'เพิ่มบัญชีใหม่'}
                                    </h3>
                                    <button onClick={() => setShowForm(false)} aria-label="ปิดหน้าต่าง" className="p-1 text-gray-400 hover:bg-gray-100 rounded-xl">
                                        <X size={18} />
                                    </button>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-semibold text-gray-500 mb-1.5 uppercase">ชื่อ-นามสกุล</label>
                                        <input
                                            type="text"
                                            value={formData.name}
                                            onChange={e => setFormData(f => ({ ...f, name: e.target.value }))}
                                            placeholder="เช่น สมชาย ใจดี"
                                            className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/80 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-gray-500 mb-1.5 uppercase">อีเมล</label>
                                        <input
                                            type="email"
                                            value={formData.email}
                                            onChange={e => setFormData(f => ({ ...f, email: e.target.value }))}
                                            placeholder="admin@example.com"
                                            disabled={isEditing}
                                            className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/80 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30 disabled:opacity-50"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-gray-500 mb-1.5 uppercase">
                                            รหัสผ่าน {isEditing && <span className="text-gray-400 normal-case">(เว้นว่างถ้าไม่เปลี่ยน)</span>}
                                        </label>
                                        <div className="relative">
                                            <input
                                                type={showPassword ? 'text' : 'password'}
                                                value={formData.password}
                                                onChange={e => setFormData(f => ({ ...f, password: e.target.value }))}
                                                placeholder={isEditing ? '(ไม่เปลี่ยน)' : 'รหัสผ่านใหม่'}
                                                className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-gray-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/80 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setShowPassword(v => !v)}
                                                aria-label={showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                                                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
                                            >
                                                {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                                            </button>
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-2 gap-3">
                                        <div>
                                            <label className="block text-xs font-semibold text-gray-500 mb-1.5 uppercase">Role</label>
                                            <select
                                                value={formData.role}
                                                onChange={e => setFormData(f => ({ ...f, role: e.target.value as any }))}
                                                className="w-full px-3 py-2.5 rounded-xl border border-gray-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/80 text-sm focus:outline-none"
                                            >
                                                <option value="admin">Admin</option>
                                                <option value="doctor">Doctor</option>
                                                <option value="nurse">Nurse</option>
                                                <option value="viewer">Viewer</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className="block text-xs font-semibold text-gray-500 mb-1.5 uppercase">สถานะบัญชี</label>
                                            <select
                                                value={formData.status}
                                                onChange={e => setFormData(f => ({ ...f, status: e.target.value as any }))}
                                                className="w-full px-3 py-2.5 rounded-xl border border-gray-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/80 text-sm focus:outline-none"
                                            >
                                                <option value="active">เปิดใช้งาน (Active)</option>
                                                <option value="inactive">ระงับการใช้งาน (Inactive)</option>
                                            </select>
                                        </div>
                                    </div>
                                </div>
                                <div className="flex gap-2 mt-5 justify-end">
                                    <button onClick={() => setShowForm(false)} className="px-4 py-2 rounded-xl text-sm font-medium text-gray-500 hover:bg-gray-100">
                                        ยกเลิก
                                    </button>
                                    <button
                                        onClick={handleSaveAdmin}
                                        disabled={savingAdmin}
                                        className="flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white transition-colors disabled:opacity-60 shadow-sm"
                                    >
                                        {savingAdmin ? <RefreshCw size={14} className="animate-spin" /> : <Save size={14} />}
                                        บันทึก
                                    </button>
                                </div>
                            </motion.div>
                        )}
                    </AnimatePresence>

                    {/* Admin Table */}
                    {adminsLoadError && (
                        <div className="p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/40 rounded-xl text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-3">
                            <span className="flex items-center gap-1.5">
                                <XCircle size={14} />
                                <strong>โหลดรายชื่อ Admin ไม่สำเร็จ</strong> ตรวจสอบการเชื่อมต่อ Google Sheets แล้วลองใหม่
                            </span>
                            <button
                                onClick={loadAdmins}
                                className="shrink-0 px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-semibold"
                            >
                                ลองใหม่
                            </button>
                        </div>
                    )}
                    <div className="glass-panel rounded-2xl overflow-hidden">
                        {loadingAdmins ? (
                            <div className="flex items-center justify-center py-16 gap-3 text-gray-400">
                                <RefreshCw size={20} className="animate-spin" />
                                <span>กำลังโหลดรายชื่อ...</span>
                            </div>
                        ) : admins.length === 0 ? (
                            <div className="text-center py-12 text-gray-400 text-sm">
                                {adminsLoadError ? 'ไม่สามารถโหลดรายชื่อ Admin ได้' : 'ยังไม่มีบัญชี Admin ในระบบ'}
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm">
                                    <thead>
                                        <tr className="border-b border-gray-100 dark:border-slate-800 bg-gray-50/60 dark:bg-slate-800/40">
                                            <th scope="col" className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">ชื่อ / อีเมล</th>
                                            <th scope="col" className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Role</th>
                                            <th scope="col" className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">สถานะบัญชี</th>
                                            <th scope="col" className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">สร้างเมื่อ</th>
                                            <th scope="col" className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase text-right">จัดการ</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {admins.map(admin => (
                                            <tr key={admin.id} className="border-b border-gray-50 dark:border-slate-800/60 hover:bg-gray-50/50 dark:hover:bg-slate-800/30 transition-colors">
                                                <td className="px-5 py-3.5">
                                                    <div className="flex items-center gap-3">
                                                        <div className="w-8 h-8 rounded-full bg-indigo-100 dark:bg-indigo-900/40 flex items-center justify-center text-indigo-600 dark:text-indigo-400 font-bold text-sm shrink-0">
                                                            {(admin.name.charAt(0) || '?').toUpperCase()}
                                                        </div>
                                                        <div>
                                                            <div className="flex items-center gap-1.5">
                                                                <p className="font-semibold text-gray-700 dark:text-gray-200">{admin.name || '-'}</p>
                                                                {admin.email?.toLowerCase() === state.settings.adminProfile?.email?.toLowerCase() && (
                                                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300">
                                                                        คุณ
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <p className="text-xs text-gray-400">{admin.email}</p>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3.5">
                                                    <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold ${ROLE_COLORS[admin.role] || ROLE_COLORS.viewer}`}>
                                                        {admin.role === 'admin' ? <ShieldCheck size={11} /> : <ShieldOff size={11} />}
                                                        {ROLE_LABELS[admin.role] || admin.role}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3.5">
                                                    <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold ${STATUS_COLORS[admin.status] || ''}`}>
                                                        <span className={`w-1.5 h-1.5 rounded-full ${admin.status === 'active' ? 'bg-emerald-500' : 'bg-red-500'}`} />
                                                        {admin.status === 'active' ? 'เปิดใช้งาน' : 'ระงับการใช้งาน'}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3.5 text-xs text-gray-400">
                                                    {formatDate(admin.createdAt || '')}
                                                </td>
                                                <td className="px-4 py-3.5 text-right">
                                                    <div className="flex items-center justify-end gap-1.5">
                                                        {confirmDeleteId === admin.id ? (
                                                            <div className="flex items-center gap-1.5">
                                                                <span className="text-xs text-gray-500">ยืนยันลบ?</span>
                                                                <button
                                                                    onClick={() => handleDeleteAdmin(admin)}
                                                                    disabled={deletingId === admin.id}
                                                                    className="px-2 py-1 rounded bg-red-600 text-white text-xs font-semibold disabled:opacity-60"
                                                                >
                                                                    ลบ
                                                                </button>
                                                                <button onClick={() => setConfirmDeleteId(null)} aria-label="ยกเลิกการลบ" className="p-1 text-gray-400 hover:bg-gray-100 rounded">
                                                                    <X size={12} />
                                                                </button>
                                                            </div>
                                                        ) : (
                                                            <>
                                                                <button
                                                                    onClick={() => {
                                                                        setFormData({ id: admin.id, name: admin.name, email: admin.email, password: '', role: admin.role, status: admin.status })
                                                                        setIsEditing(true)
                                                                        setShowForm(true)
                                                                    }}
                                                                    aria-label={`แก้ไขบัญชี ${admin.name || admin.email}`}
                                                                    className="p-1.5 text-indigo-500 hover:bg-indigo-50 dark:hover:bg-indigo-900/20 rounded-lg"
                                                                    title="แก้ไข"
                                                                >
                                                                    <Pencil size={14} />
                                                                </button>
                                                                {admin.email?.toLowerCase() === state.settings.adminProfile?.email?.toLowerCase() ? (
                                                                    <span className="p-1.5 text-gray-300 dark:text-slate-600 cursor-not-allowed" title="ไม่สามารถลบบัญชีของตัวเองได้">
                                                                        <Trash2 size={14} />
                                                                    </span>
                                                                ) : (
                                                                    <button
                                                                        onClick={() => setConfirmDeleteId(admin.id)}
                                                                        aria-label={`ลบบัญชี ${admin.name || admin.email}`}
                                                                        className="p-1.5 text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg"
                                                                        title="ลบ"
                                                                    >
                                                                        <Trash2 size={14} />
                                                                    </button>
                                                                )}
                                                            </>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* TAB 4: GLOBAL HEALTH THRESHOLDS (NO FALL DETECTION) */}
            {activeTab === 'thresholds' && (
                <div className="space-y-6 max-w-4xl">
                    <div className="glass-panel p-6 rounded-3xl space-y-6">
                        <div className="border-b border-gray-100 dark:border-slate-800 pb-4">
                            <h2 className="text-lg font-bold text-gray-800 dark:text-gray-100 flex items-center gap-2">
                                <Activity className="text-indigo-600" size={22} />
                                กำหนดเกณฑ์สุขภาพส่วนกลาง (Global Health Thresholds)
                            </h2>
                            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                                เกณฑ์ที่ตั้งค่าตรงนี้จะมีผลต่อการคำนวณคะแนนสุขภาพ และส่งผลต่อการส่งแจ้งเตือนฉุกเฉินของผู้ป่วยทุกคนในระบบ
                            </p>
                        </div>

                        {/* Section 1: Heart Rate */}
                        <div className="space-y-4">
                            <div className="flex items-center gap-2">
                                <span className="p-2 rounded-xl bg-red-100 dark:bg-red-900/30 text-red-600">
                                    <Heart size={18} />
                                </span>
                                <div>
                                    <h3 className="font-bold text-gray-800 dark:text-gray-200 text-sm">
                                        เกณฑ์อัตราการเต้นของหัวใจ (Heart Rate / BPM)
                                    </h3>
                                    <p className="text-xs text-gray-400">ค่าปกติของผู้สูงอายุขณะพักผ่อนอยู่ที่ 60 - 100 ครั้ง/นาที</p>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800">
                                    <label className="block text-xs font-semibold text-sky-600 dark:text-sky-400 uppercase mb-1">
                                        ชีพจรต่ำกว่าเกณฑ์ (Min BPM)
                                    </label>
                                    <div className="flex items-center gap-2">
                                        <input
                                            type="number"
                                            value={hrThresholds.min}
                                            onChange={e => setHrThresholds(t => ({ ...t, min: Number(e.target.value) }))}
                                            className="w-full text-lg font-bold px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                                        />
                                        <span className="text-xs text-gray-400">BPM</span>
                                    </div>
                                    <p className="text-[11px] text-gray-400 mt-1">เตือนเมื่อชีพจรต่ำกว่าค่านี้ (หัวใจเต้นช้า)</p>
                                </div>

                                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800">
                                    <label className="block text-xs font-semibold text-amber-600 dark:text-amber-400 uppercase mb-1">
                                        ชีพจรสูงเกินเกณฑ์ (Max BPM)
                                    </label>
                                    <div className="flex items-center gap-2">
                                        <input
                                            type="number"
                                            value={hrThresholds.max}
                                            onChange={e => setHrThresholds(t => ({ ...t, max: Number(e.target.value) }))}
                                            className="w-full text-lg font-bold px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                                        />
                                        <span className="text-xs text-gray-400">BPM</span>
                                    </div>
                                    <p className="text-[11px] text-gray-400 mt-1">เตือนเมื่อชีพจรสูงเกินค่านี้ (เตือนระวัง)</p>
                                </div>

                                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800">
                                    <label className="block text-xs font-semibold text-red-600 dark:text-red-400 uppercase mb-1">
                                        ชีพจรสูงวิกฤต (Critical BPM)
                                    </label>
                                    <div className="flex items-center gap-2">
                                        <input
                                            type="number"
                                            value={hrThresholds.criticalMax}
                                            onChange={e => setHrThresholds(t => ({ ...t, criticalMax: Number(e.target.value) }))}
                                            className="w-full text-lg font-bold px-3 py-2 rounded-xl border border-red-200 dark:border-red-900/50 bg-white dark:bg-slate-800 text-red-600"
                                        />
                                        <span className="text-xs text-gray-400">BPM</span>
                                    </div>
                                    <p className="text-[11px] text-red-400 mt-1">เด้งเตือนภัยระดับวิกฤตฉุกเฉินทันที</p>
                                </div>
                            </div>
                        </div>

                        {/* Section 2: Temperature */}
                        <div className="space-y-4 pt-4 border-t border-gray-100 dark:border-slate-800">
                            <div className="flex items-center gap-2">
                                <span className="p-2 rounded-xl bg-orange-100 dark:bg-orange-900/30 text-orange-600">
                                    <Thermometer size={18} />
                                </span>
                                <div>
                                    <h3 className="font-bold text-gray-800 dark:text-gray-200 text-sm">
                                        เกณฑ์อุณหภูมิร่างกาย (Body Temperature / °C)
                                    </h3>
                                    <p className="text-xs text-gray-400">อุณหภูมิร่างกายปกติอยู่ที่ 36.5 - 37.2 °C</p>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800">
                                    <label className="block text-xs font-semibold text-sky-600 dark:text-sky-400 uppercase mb-1">
                                        อุณหภูมิต่ำกว่าเกณฑ์ (Min °C)
                                    </label>
                                    <div className="flex items-center gap-2">
                                        <input
                                            type="number"
                                            step="0.1"
                                            value={tempThresholds.min}
                                            onChange={e => setTempThresholds(t => ({ ...t, min: Number(e.target.value) }))}
                                            className="w-full text-lg font-bold px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                                        />
                                        <span className="text-xs text-gray-400">°C</span>
                                    </div>
                                    <p className="text-[11px] text-gray-400 mt-1">เตือนภาวะตัวเย็นเกิน (Hypothermia)</p>
                                </div>

                                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800">
                                    <label className="block text-xs font-semibold text-amber-600 dark:text-amber-400 uppercase mb-1">
                                        อุณหภูมิเริ่มมีไข้ (Fever Max °C)
                                    </label>
                                    <div className="flex items-center gap-2">
                                        <input
                                            type="number"
                                            step="0.1"
                                            value={tempThresholds.max}
                                            onChange={e => setTempThresholds(t => ({ ...t, max: Number(e.target.value) }))}
                                            className="w-full text-lg font-bold px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                                        />
                                        <span className="text-xs text-gray-400">°C</span>
                                    </div>
                                    <p className="text-[11px] text-gray-400 mt-1">เตือนเมื่อเริ่มมีไข้ต่ำ</p>
                                </div>

                                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800">
                                    <label className="block text-xs font-semibold text-red-600 dark:text-red-400 uppercase mb-1">
                                        ไข้สูงวิกฤต (Critical High °C)
                                    </label>
                                    <div className="flex items-center gap-2">
                                        <input
                                            type="number"
                                            step="0.1"
                                            value={tempThresholds.criticalHigh}
                                            onChange={e => setTempThresholds(t => ({ ...t, criticalHigh: Number(e.target.value) }))}
                                            className="w-full text-lg font-bold px-3 py-2 rounded-xl border border-red-200 dark:border-red-900/50 bg-white dark:bg-slate-800 text-red-600"
                                        />
                                        <span className="text-xs text-gray-400">°C</span>
                                    </div>
                                    <p className="text-[11px] text-red-400 mt-1">เด้งเตือนภาวะไข้สูงวิกฤตทันที</p>
                                </div>
                            </div>
                        </div>

                        {/* Action buttons */}
                        <div className="flex justify-between items-center pt-4 border-t border-gray-100 dark:border-slate-800">
                            <button
                                onClick={handleResetThresholds}
                                className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-500 hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors"
                            >
                                รีเซ็ตเป็นค่าแนะนำทางการแพทย์
                            </button>
                            <button
                                id="btn-save-thresholds"
                                onClick={handleSaveThresholds}
                                disabled={savingThresholds}
                                className="flex items-center gap-2 px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl text-sm shadow-md transition-colors disabled:opacity-60"
                            >
                                {savingThresholds ? <RefreshCw size={16} className="animate-spin" /> : <Save size={16} />}
                                บันทึกเกณฑ์สุขภาพกลาง
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* TAB 5: SYSTEM & DATABASE (Item 6) */}
            {activeTab === 'system' && (
                <div className="space-y-6 max-w-4xl">
                    {/* Google Sheets API Status */}
                    <div className="glass-panel p-6 rounded-3xl space-y-5">
                        <div className="flex items-center justify-between border-b border-gray-100 dark:border-slate-800 pb-4">
                            <div>
                                <h2 className="text-lg font-bold text-gray-800 dark:text-gray-100 flex items-center gap-2">
                                    <Server size={22} className="text-emerald-600" />
                                    การเชื่อมต่อฐานข้อมูล Google Sheets
                                </h2>
                                <p className="text-xs text-gray-400 mt-0.5">สถานะการรับ-ส่งข้อมูลระหว่างหน้าเว็บกับ Google Apps Script Webhook</p>
                            </div>
                            <div className="flex items-center gap-2">
                                <button
                                    onClick={handleForceSync}
                                    disabled={forceSyncing}
                                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 text-xs font-semibold transition-colors disabled:opacity-50"
                                >
                                    <RefreshCw size={13} className={forceSyncing ? 'animate-spin' : ''} />
                                    ซิงค์ข้อมูลเดี๋ยวนี้
                                </button>
                                <button
                                    id="btn-test-connection"
                                    onClick={handleTestConnection}
                                    disabled={testingConnection}
                                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm transition-colors disabled:opacity-50"
                                >
                                    {testingConnection ? <RefreshCw size={13} className="animate-spin" /> : <Wifi size={13} />}
                                    ทดสอบการเชื่อมต่อ (Ping)
                                </button>
                            </div>
                        </div>

                        {/* Connection Card */}
                        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800 space-y-3">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-semibold text-gray-500 uppercase">Apps Script Webhook Endpoint</span>
                                <div className="flex items-center gap-3">
                                    <button
                                        onClick={() => setShowFullUrl(v => !v)}
                                        className="text-xs text-gray-500 dark:text-gray-400 flex items-center gap-1 hover:underline"
                                    >
                                        {showFullUrl ? <EyeOff size={13} /> : <Eye size={13} />}
                                        {showFullUrl ? 'ซ่อน URL' : 'แสดง URL เต็ม'}
                                    </button>
                                    <button
                                        onClick={() => {
                                            navigator.clipboard.writeText(GOOGLE_SCRIPT_URL || '')
                                            setCopiedUrl(true)
                                            setTimeout(() => setCopiedUrl(false), 2000)
                                        }}
                                        className="text-xs text-indigo-600 dark:text-indigo-400 flex items-center gap-1 hover:underline"
                                    >
                                        {copiedUrl ? <Check size={13} /> : <Copy size={13} />}
                                        {copiedUrl ? 'คัดลอกแล้ว' : 'คัดลอก URL'}
                                    </button>
                                </div>
                            </div>
                            <code className="block text-xs font-mono bg-white dark:bg-slate-800 p-2.5 rounded-xl text-slate-600 dark:text-slate-300 break-all border border-slate-200 dark:border-slate-700">
                                {GOOGLE_SCRIPT_URL
                                    ? (showFullUrl ? GOOGLE_SCRIPT_URL : maskUrl(GOOGLE_SCRIPT_URL))
                                    : '(ไม่ได้ตั้งค่า VITE_GOOGLE_SCRIPT_URL)'}
                            </code>
                            <p className="text-[11px] text-gray-400">
                                URL นี้เข้าถึงฐานข้อมูลได้โดยตรง ไม่ควรแชร์หรือแคปหน้าจอส่งต่อให้ผู้ที่ไม่เกี่ยวข้อง
                            </p>

                            {connectionResult && (
                                <div className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
                                    connectionResult.success
                                        ? 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                                        : 'bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800'
                                }`}>
                                    {connectionResult.success ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
                                    <span>
                                        {connectionResult.success
                                            ? `การเชื่อมต่อสมบูรณ์ (Latency: ${connectionResult.latencyMs} ms) เซิร์ฟเวอร์ตอบสนองปกติ`
                                            : `เกิดข้อผิดพลาด: ${connectionResult.error}`}
                                    </span>
                                </div>
                            )}
                        </div>

                        {/* Database stats summary */}
                        <div className="grid grid-cols-3 gap-3 text-center">
                            <div className="p-3.5 rounded-2xl bg-white/70 dark:bg-slate-900/40 border border-slate-100 dark:border-slate-800">
                                <p className="text-xl font-bold text-gray-800 dark:text-gray-100">{state.patients.length}</p>
                                <p className="text-[11px] text-gray-400 uppercase mt-0.5">แถวใน Sheet Patients</p>
                            </div>
                            <div className="p-3.5 rounded-2xl bg-white/70 dark:bg-slate-900/40 border border-slate-100 dark:border-slate-800">
                                <p className="text-xl font-bold text-gray-800 dark:text-gray-100">{state.alerts.length}</p>
                                <p className="text-[11px] text-gray-400 uppercase mt-0.5">แถวใน Sheet Alerts</p>
                            </div>
                            <div className="p-3.5 rounded-2xl bg-white/70 dark:bg-slate-900/40 border border-slate-100 dark:border-slate-800">
                                <p className="text-xl font-bold text-gray-800 dark:text-gray-100">{adminsLoadError ? '-' : admins.length}</p>
                                <p className="text-[11px] text-gray-400 uppercase mt-0.5">บัญชีใน Sheet admin_accounts</p>
                            </div>
                        </div>
                    </div>

                    {/* Data Retention Settings */}
                    <div className="glass-panel p-6 rounded-3xl space-y-4">
                        <div className="flex items-center gap-2 border-b border-gray-100 dark:border-slate-800 pb-3">
                            <HardDrive className="text-purple-600" size={20} />
                            <div>
                                <h3 className="font-bold text-gray-800 dark:text-gray-200 text-sm">
                                    การจัดการอายุข้อมูล Log (Data Retention Policy)
                                </h3>
                                <p className="text-xs text-gray-400">ควบคุมจำนวนวันที่เก็บข้อมูลเซนเซอร์ไม้เท้าใน Google Sheets เพื่อป้องกันไม่ให้ชีตอืดหรือหน่วง</p>
                            </div>
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800">
                            <div>
                                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                    ระยะเวลาเก็บ Log ข้อมูลย้อนหลัง
                                </label>
                                <p className="text-xs text-gray-400">
                                    ข้อมูล Log ที่เก่ากว่านี้จะถูกซ่อนหรือล้างออกโดย Time-trigger อัตโนมัติ
                                </p>
                            </div>
                            <div className="flex items-center gap-3">
                                <select
                                    value={dataRetentionDays}
                                    onChange={e => setDataRetentionDays(Number(e.target.value))}
                                    className="px-4 py-2 rounded-xl text-sm font-bold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none"
                                >
                                    <option value={7}>7 วัน (แนะนำ)</option>
                                    <option value={14}>14 วัน</option>
                                    <option value={30}>30 วัน (1 เดือน)</option>
                                    <option value={90}>90 วัน (3 เดือน)</option>
                                </select>
                                <button
                                    onClick={handleSaveDataRetention}
                                    disabled={savingRetention}
                                    className="flex items-center gap-1.5 px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-colors"
                                >
                                    {savingRetention ? <RefreshCw size={12} className="animate-spin" /> : <Save size={12} />}
                                    บันทึก
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Local Cache Management */}
                    <div className="glass-panel p-6 rounded-3xl space-y-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <h3 className="font-bold text-gray-800 dark:text-gray-200 text-sm flex items-center gap-2">
                                    <RefreshCcw size={18} className="text-amber-500" />
                                    การจัดการแคชภายในเครื่อง (Local Storage Cache)
                                </h3>
                                <p className="text-xs text-gray-400 mt-0.5">
                                    ระบบบันทึกข้อมูลบางส่วนไว้ในเครื่องเพื่อให้เปิดเว็บได้ทันที หากข้อมูลไม่ตรง สามารถล้างแคชเพื่อให้ระบบโหลดใหม่ทั้งหมดได้
                                </p>
                            </div>
                            <button
                                onClick={handleClearCache}
                                className="px-4 py-2 rounded-xl text-xs font-semibold text-red-600 bg-red-50 dark:bg-red-900/20 hover:bg-red-100 transition-colors"
                            >
                                ล้างแคชและโหลดใหม่
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* TAB 6: AUDIT LOGS */}
            {activeTab === 'logs' && (
                <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
                        <div className="relative flex-1 max-w-sm w-full">
                            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                            <input
                                type="text"
                                placeholder="ค้นหาตามชื่อผู้ป่วย หรือประเภทการเตือน..."
                                value={logSearch}
                                onChange={e => setLogSearch(e.target.value)}
                                className="w-full pl-9 pr-4 py-2 rounded-xl text-sm border border-gray-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/80 text-gray-700 dark:text-gray-200 focus:outline-none"
                            />
                        </div>

                        <div className="flex items-center gap-2 w-full sm:w-auto">
                            {(['all', 'critical', 'warning', 'resolved'] as const).map(f => (
                                <button
                                    key={f}
                                    onClick={() => setLogFilter(f)}
                                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                                        logFilter === f
                                            ? 'bg-indigo-600 text-white shadow-sm'
                                            : 'bg-white dark:bg-slate-800 text-gray-600 dark:text-gray-400 hover:bg-gray-100'
                                    }`}
                                >
                                    {f === 'all' ? 'ทั้งหมด' : f === 'critical' ? 'วิกฤต' : f === 'warning' ? 'เตือนภัย' : 'แก้ไขแล้ว'}
                                </button>
                            ))}
                            <button
                                onClick={exportAlertLogsCSV}
                                disabled={filteredAlerts.length === 0}
                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white dark:bg-slate-800 text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-700 border border-gray-200 dark:border-slate-700 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                                <Download size={14} />
                                Export CSV
                            </button>
                        </div>
                    </div>

                    <div className="glass-panel rounded-2xl overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="border-b border-gray-100 dark:border-slate-800 bg-gray-50/60 dark:bg-slate-800/40">
                                        <th scope="col" className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">
                                            <button onClick={() => toggleLogSort('timestamp')} className="flex items-center gap-1 hover:text-gray-700 dark:hover:text-gray-300">
                                                วัน-เวลา
                                                {logSortField === 'timestamp' && (logSortDir === 'asc' ? <ChevronUp size={12} /> : <ChevronDown size={12} />)}
                                            </button>
                                        </th>
                                        <th scope="col" className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">ผู้ป่วย</th>
                                        <th scope="col" className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">ประเภทการแจ้งเตือน</th>
                                        <th scope="col" className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">
                                            <button onClick={() => toggleLogSort('severityClass')} className="flex items-center gap-1 hover:text-gray-700 dark:hover:text-gray-300">
                                                ระดับความรุนแรง
                                                {logSortField === 'severityClass' && (logSortDir === 'asc' ? <ChevronUp size={12} /> : <ChevronDown size={12} />)}
                                            </button>
                                        </th>
                                        <th scope="col" className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">
                                            <button onClick={() => toggleLogSort('statusClass')} className="flex items-center gap-1 hover:text-gray-700 dark:hover:text-gray-300">
                                                สถานะ
                                                {logSortField === 'statusClass' && (logSortDir === 'asc' ? <ChevronUp size={12} /> : <ChevronDown size={12} />)}
                                            </button>
                                        </th>
                                        <th scope="col" className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">ผู้จัดการเคส</th>
                                        <th scope="col" className="text-right px-5 py-3 text-xs font-semibold text-gray-500 uppercase">รายละเอียด</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {paginatedAlerts.length === 0 ? (
                                        <tr>
                                            <td colSpan={7} className="text-center py-12 text-gray-400">
                                                ไม่พบบันทึกการแจ้งเตือน
                                            </td>
                                        </tr>
                                    ) : (
                                        paginatedAlerts.map(alert => (
                                            <tr
                                                key={alert.id}
                                                onClick={() => navigate(`/alerts/${alert.id}`)}
                                                className="border-b border-gray-50 dark:border-slate-800/60 hover:bg-gray-50/50 dark:hover:bg-slate-800/30 transition-colors cursor-pointer"
                                            >
                                                <td className="px-5 py-3 text-xs text-gray-400 font-mono">
                                                    {formatDate(alert.timestamp)}
                                                </td>
                                                <td className="px-4 py-3 font-semibold text-gray-800 dark:text-gray-200">
                                                    <button
                                                        onClick={e => { e.stopPropagation(); navigate(`/patients/${alert.patientId}`) }}
                                                        className="hover:underline hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors text-left"
                                                    >
                                                        {alert.patientName}
                                                    </button>
                                                </td>
                                                <td className="px-4 py-3 text-gray-600 dark:text-gray-300">
                                                    {alert.type}
                                                </td>
                                                <td className="px-4 py-3">
                                                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${SEVERITY_COLORS[alert.severityClass] || ''}`}>
                                                        {alert.severity}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3">
                                                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${STATUS_ALERT_COLORS[alert.statusClass] || ''}`}>
                                                        {alert.status}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3 text-gray-600 dark:text-gray-300">
                                                    {getLastHandler(alert) || <span className="text-gray-400">ยังไม่มีผู้จัดการ</span>}
                                                </td>
                                                <td className="px-5 py-3 text-right">
                                                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                                                        <Eye size={14} />
                                                        ดูเพิ่มเติม
                                                    </span>
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>

                        {filteredAlerts.length > 0 && (
                            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-5 py-3 border-t border-gray-100 dark:border-slate-800">
                                <div className="flex items-center gap-2 text-xs text-gray-400">
                                    <span>
                                        แสดง {(logPage - 1) * logPageSize + 1}-{Math.min(logPage * logPageSize, filteredAlerts.length)} จาก {filteredAlerts.length} รายการ
                                    </span>
                                    <select
                                        value={logPageSize}
                                        onChange={e => setLogPageSize(Number(e.target.value))}
                                        className="bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs text-gray-700 dark:text-gray-300 outline-none cursor-pointer"
                                    >
                                        <option value={10}>10</option>
                                        <option value={20}>20</option>
                                        <option value={50}>50</option>
                                    </select>
                                </div>

                                <div className="flex items-center gap-1.5">
                                    <button
                                        onClick={() => setLogPage(p => Math.max(1, p - 1))}
                                        disabled={logPage === 1}
                                        className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-slate-700 text-gray-700 dark:text-gray-300 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                                        aria-label="หน้าก่อนหน้า"
                                    >
                                        <ChevronLeft size={16} />
                                    </button>
                                    {getPaginationRange(logPage, logTotalPages).map((page, idx) => (
                                        page === '...' ? (
                                            <span key={`ellipsis-${idx}`} className="w-7 text-center text-gray-400 dark:text-gray-500 select-none text-xs font-semibold">...</span>
                                        ) : (
                                            <button
                                                key={page}
                                                onClick={() => setLogPage(Number(page))}
                                                className={`min-w-[32px] h-8 px-2 rounded-lg text-xs font-medium transition-colors ${
                                                    Number(page) === logPage
                                                        ? 'bg-indigo-600 text-white shadow-sm font-semibold'
                                                        : 'bg-gray-100 dark:bg-slate-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-slate-600'
                                                }`}
                                            >
                                                {page}
                                            </button>
                                        )
                                    ))}
                                    <button
                                        onClick={() => setLogPage(p => Math.min(logTotalPages, p + 1))}
                                        disabled={logPage === logTotalPages}
                                        className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-slate-700 text-gray-700 dark:text-gray-300 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                                        aria-label="หน้าถัดไป"
                                    >
                                        <ChevronRight size={16} />
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    )
}
