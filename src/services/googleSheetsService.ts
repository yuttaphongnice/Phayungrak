// Google Sheets Database Service

// URL โหลดจาก .env (VITE_GOOGLE_SCRIPT_URL)
export const GOOGLE_SCRIPT_URL = import.meta.env.VITE_GOOGLE_SCRIPT_URL as string

// ====================================================
// Types
// ====================================================

export interface BleRow {
    timestamp: string // ISO string
    mac: string
    temp: number
    avg_bpm: number
    fall: string
    lat: number
    lng: number
}

export interface DeviceRecord {
    id: string
    mac: string
    name: string
    patientId: string
    registeredAt: string
}

// ====================================================
// Google Sheets API
// ====================================================

/** ดึงข้อมูล Log ย้อนหลัง (ค่าเริ่มต้น 7 วัน) จาก Google Sheets */
export async function fetchBleRows(days = 7, mac?: string): Promise<BleRow[]> {
    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify({ 
                type: 'getLogs',
                days: days,
                ...(mac ? { mac } : {})
            }),
        })
        const text = await res.text()
        return JSON.parse(text)
    } catch (err) {
        console.error('[GoogleSheets] fetchBleRows failed:', err)
        return []
    }
}

/** ดึงข้อมูลผู้ป่วย (Patients) ทั้งหมดจาก Google Sheets */
export async function fetchPatientsFromSheets(): Promise<any[] | null> {
    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify({ type: 'getPatients' }),
        })
        const text = await res.text()
        const data = JSON.parse(text)
        return Array.isArray(data) ? data : null
    } catch (err) {
        console.error('[GoogleSheets] fetchPatients failed:', err)
        return null
    }
}

export async function fetchAlertsFromSheets(): Promise<any[] | null> {
    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify({ type: 'getAlerts' }),
        })
        const text = await res.text()
        const data = JSON.parse(text)
        return Array.isArray(data) ? data : null
    } catch (err) {
        console.error('[GoogleSheets] fetchAlerts failed:', err)
        return null
    }
}

/** บันทึกหรืออัปเดตโปรไฟล์ผู้ป่วยไปยัง Google Sheets */
export async function savePatientToSheets(patient: any): Promise<boolean> {
    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify({
                type: 'savePatient',
                data: patient
            }),
        })
        const result = await res.json()
        return result.success === true
    } catch (err) {
        console.error('[GoogleSheets] savePatient failed:', err)
        return false
    }
}

/** ลบข้อมูลผู้ป่วยออกจาก Google Sheets */
export async function deletePatientFromSheets(patientId: string): Promise<boolean> {
    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify({ type: 'deletePatient', id: patientId }),
        })
        const text = await res.text()
        const result = JSON.parse(text)
        return result.success === true
    } catch (err) {
        console.error('[GoogleSheets] deletePatient failed:', err)
        return false
    }
}

/** 
 * ตรวจสอบ Login โดยไปเทียบกับ sheet admin_accounts ใน Apps Script 
 */
export async function loginToSheets(email: string, password: string): Promise<{
    success: boolean
    user?: { email: string; name: string; role?: string; status?: string }
    error?: string
}> {
    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify({ type: 'login', email, password }),
        })
        const text = await res.text()
        const result = JSON.parse(text)
        if (result.success === true) {
            return {
                success: true,
                user: result.user || {
                    email: email,
                    name: result.name || '',
                    role: result.role || '',
                    status: result.status || 'active',
                }
            }
        }
        return { success: false, error: result.error || 'อีเมลหรือรหัสผ่านไม่ถูกต้อง' }
    } catch (err) {
        console.error('[GoogleSheets] login failed:', err)
        return { success: false, error: 'เกิดข้อผิดพลาดในการเชื่อมต่อระบบ' }
    }
}

/** 
 * บันทึก Alert หรือข้อมูลการแก้ไข Alert ไป Sheets 
 */
export async function saveAlertToSheets(alertData: any): Promise<void> {
    try {
        const payload = {
            ...alertData,
            notes: alertData.notes ? JSON.stringify(alertData.notes) : '[]'
        }
        await fetch(GOOGLE_SCRIPT_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify({ type: 'saveAlert', data: payload }),
        })
    } catch (error) {
        console.error('[GoogleSheets] Error saving alert:', error)
    }
}

/** ดึงรายชื่อ Admin accounts ทั้งหมดจาก Sheets (sheet: admin_accounts) */
export async function fetchAdminAccounts(): Promise<any[] | null> {
    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify({ type: 'getAdmins' }),
        })
        const text = await res.text()
        const data = JSON.parse(text)
        return Array.isArray(data) ? data : null
    } catch (err) {
        console.error('[GoogleSheets] fetchAdminAccounts failed:', err)
        return null
    }
}

/** เพิ่มหรือแก้ไข Admin account ใน Sheets */
export async function saveAdminAccount(account: any): Promise<boolean> {
    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify({ type: 'saveAdmin', data: account }),
        })
        const text = await res.text()
        const result = JSON.parse(text)
        return result.success === true
    } catch (err) {
        console.error('[GoogleSheets] saveAdminAccount failed:', err)
        return false
    }
}

/** ลบ Admin account ออกจาก Sheets */
export async function deleteAdminAccount(id: string): Promise<boolean> {
    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify({ type: 'deleteAdmin', id }),
        })
        const text = await res.text()
        const result = JSON.parse(text)
        return result.success === true
    } catch (err) {
        console.error('[GoogleSheets] deleteAdminAccount failed:', err)
        return false
    }
}

/** ดึงรายการไม้เท้าที่ลงทะเบียนไว้ล่วงหน้าจาก Sheets (sheet: Devices) */
export async function fetchDevicesFromSheets(): Promise<DeviceRecord[] | null> {
    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify({ type: 'getDevices' }),
        })
        const text = await res.text()
        const data = JSON.parse(text)
        return Array.isArray(data) ? data : null
    } catch (err) {
        console.error('[GoogleSheets] fetchDevices failed:', err)
        return null
    }
}

/** เพิ่มหรือแก้ไขไม้เท้าที่ลงทะเบียนใน Sheets */
export async function saveDeviceToSheets(device: DeviceRecord): Promise<boolean> {
    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify({ type: 'saveDevice', data: device }),
        })
        const text = await res.text()
        const result = JSON.parse(text)
        return result.success === true
    } catch (err) {
        console.error('[GoogleSheets] saveDevice failed:', err)
        return false
    }
}

/** ลบไม้เท้าที่ลงทะเบียนออกจาก Sheets (ระบุด้วย id หรือ mac) */
export async function deleteDeviceFromSheets(idOrMac: string): Promise<boolean> {
    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify({ type: 'deleteDevice', id: idOrMac }),
        })
        const text = await res.text()
        const result = JSON.parse(text)
        return result.success === true
    } catch (err) {
        console.error('[GoogleSheets] deleteDevice failed:', err)
        return false
    }
}

/** ทดสอบการเชื่อมต่อ Google Sheets และวัด Latency */
export async function testSheetsConnection(): Promise<{ success: boolean; latencyMs: number; error?: string }> {
    const start = Date.now()
    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, { method: 'GET' })
        const latencyMs = Date.now() - start
        if (res.ok) {
            return { success: true, latencyMs }
        }
        return { success: false, latencyMs, error: `HTTP ${res.status}` }
    } catch (err) {
        return { success: false, latencyMs: Date.now() - start, error: err instanceof Error ? err.message : 'Connection failed' }
    }
}
