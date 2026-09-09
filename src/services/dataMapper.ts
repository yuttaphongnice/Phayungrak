import { BleRow } from './googleSheetsService'
import { Patient, HealthDataMap, Alert, HeartRateEntry, TemperatureEntry, AppState } from '../types'
import { parseDate, nowAsStoredTimestamp } from '../utils'

export function mapSheetsToPatients(rawPatients: any[]): Patient[] {
    return rawPatients.map(p => ({
        id: String(p.id) || '',
        name: p.name || '',
        age: Number(p.age) || 0,
        gender: p.gender || '-',
        bloodType: p.bloodType || '-',
        emergencyContact: {
            name: p.em_name || '-',
            phone: p.em_phone !== undefined && p.em_phone !== null ? String(p.em_phone) : '-',
            relation: p.em_relation || '-'
        },
        address: p.address || '',
        medical: {
            conditions: p.medical_conditions ? String(p.medical_conditions).split(',').map(s => s.trim()).filter(Boolean) : [],
            medications: p.medical_medications ? String(p.medical_medications).split(',').map(s => s.trim()).filter(Boolean) : [],
            allergies: p.medical_allergies ? String(p.medical_allergies).split(',').map(s => s.trim()).filter(Boolean) : [],
            notes: p.medical_notes || ''
        },
        mac: p.mac || p.deviceId || '',
        isActive: p.isActive === 'true' || p.isActive === true,
        lastSync: p.lastSync || '',
        location: { lat: 0, lng: 0, label: '-' }
    }))
}

export function mapSheetsToAppState(
    rows: BleRow[],
    remotePatients: any[],
    remoteAlerts: any[],
    currentState: AppState
): { patients: Patient[], healthData: HealthDataMap, alerts: Alert[] } {

    // If Sheets has data, use it as the source of truth for the patient list.
    const remoteMapped = mapSheetsToPatients(remotePatients)
    let patients: Patient[]

    if (remoteMapped.length > 0) {
        const localMap = new Map<string, Patient>(currentState.patients.map(p => [p.id, p]))
        const remoteIds = new Set(remoteMapped.map(p => p.id))
        patients = remoteMapped.map(remote => {
            const local = localMap.get(remote.id)
            return local ? { ...local, ...remote } : remote
        })
        // Keep locally-added patients that haven't synced to Sheets yet
        const localOnly = currentState.patients.filter(p => !remoteIds.has(p.id))
        if (localOnly.length > 0) patients = [...patients, ...localOnly]
    } else {
        patients = [...currentState.patients]
    }

    const healthData = { ...currentState.healthData }

    // Build a set of known patient IDs to filter out stray alerts (e.g. from other systems)
    const knownPatientIds = new Set(patients.map(p => p.id))

    // Map remote alerts safely with fallback for note/notes column
    // Only include alerts whose patientId belongs to our patient list
    const alerts: Alert[] = remoteAlerts.filter((row: any) => knownPatientIds.has(String(row.patientId || ''))).map((row: any) => {
        let parsedNotes: any[] = []
        const rawNotes = row.notes || row.note
        if (rawNotes) {
            if (typeof rawNotes === 'string') {
                try {
                    const parsed = JSON.parse(rawNotes)
                    parsedNotes = Array.isArray(parsed) ? parsed : [{ text: rawNotes, time: row.timestamp || nowAsStoredTimestamp() }]
                } catch {
                    parsedNotes = [{ text: rawNotes, time: row.timestamp || nowAsStoredTimestamp() }]
                }
            } else if (Array.isArray(rawNotes)) {
                parsedNotes = rawNotes
            }
        }

        return {
            id: String(row.id || ''),
            patientId: String(row.patientId || ''),
            patientName: row.patientName || '',
            type: row.type || '',
            category: row.category as any,
            severity: row.severity || '',
            severityClass: row.severityClass as any,
            status: row.status || '',
            statusClass: row.statusClass as any,
            timestamp: row.timestamp || nowAsStoredTimestamp(),
            description: row.description || row.location || '',
            notes: parsedNotes
        }
    })

    // Merge any locally added notes or statuses from currentState so polling doesn't overwrite them
    if (currentState.alerts && currentState.alerts.length > 0) {
        for (const localAlert of currentState.alerts) {
            const remoteAlert = alerts.find(a => a.id === localAlert.id)
            if (remoteAlert) {
                if (localAlert.notes && localAlert.notes.length > remoteAlert.notes.length) {
                    remoteAlert.notes = localAlert.notes
                }
                if (localAlert.statusClass === 'resolved' && remoteAlert.statusClass !== 'resolved') {
                    remoteAlert.status = localAlert.status
                    remoteAlert.statusClass = localAlert.statusClass
                } else if (localAlert.statusClass === 'pending' && remoteAlert.statusClass === 'unresolved') {
                    remoteAlert.status = localAlert.status
                    remoteAlert.statusClass = localAlert.statusClass
                }
            }
        }
    }

    // Group rows by mac address
    const rowsByMac: Record<string, BleRow[]> = {}
    for (const row of rows) {
        if (!rowsByMac[row.mac]) rowsByMac[row.mac] = []
        rowsByMac[row.mac].push(row)
    }

    const settings = currentState.settings

    for (const mac of Object.keys(rowsByMac)) {
        const deviceRows = rowsByMac[mac]
        deviceRows.sort((a, b) => parseDate(a.timestamp).getTime() - parseDate(b.timestamp).getTime())

        let patientIndex = patients.findIndex(p => p.mac === mac)
        if (patientIndex === -1) continue

        const patient = { ...patients[patientIndex] }

        if (!healthData[patient.id]) {
            healthData[patient.id] = {
                heartRate: { '24h': [], '7d': [], '30d': [] },
                temperature: { '24h': [], '7d': [], '30d': [] }
            }
        }

        const hr24h: HeartRateEntry[] = []
        const temp24h: TemperatureEntry[] = []
        const hr7d: HeartRateEntry[] = []
        const temp7d: TemperatureEntry[] = []

        const latestTimestamp = deviceRows.length > 0 
            ? parseDate(deviceRows[deviceRows.length - 1].timestamp).getTime() 
            : Date.now()
        const cutoff24h = latestTimestamp - 24 * 60 * 60 * 1000

        // Track whether each condition is in an ongoing abnormal episode so a continuous
        // breach (readings arrive every ~10s) creates just one alert — a new one is only
        // raised once the reading returns to normal and then breaches again. A single
        // normal reading doesn't count as "recovered" (sensor noise near the threshold
        // could flicker) — it takes NORMAL_STREAK_TO_CLEAR consecutive normal readings.
        const NORMAL_STREAK_TO_CLEAR = 2
        let prevIsFall = false
        let fallNormalStreak = 0
        let prevIsHrHigh = false
        let hrHighNormalStreak = 0
        let prevIsHrLow = false
        let hrLowNormalStreak = 0
        let prevIsTempHigh = false
        let tempHighNormalStreak = 0

        // Readings outside a physiologically-plausible range aren't a real vital sign — they're
        // the sensor reporting ambient temperature / no pulse signal because the patient isn't
        // holding the cane right now. Keeping them out of the charted series (and out of the
        // min/max stat cards, which read from these same arrays) stops a "not worn" moment from
        // showing up as a 0 BPM heart rate or a 27°C body temperature.
        const isPlausibleBpm = (v: number) => Number.isFinite(v) && v >= 30 && v <= 220
        const isPlausibleTemp = (v: number) => Number.isFinite(v) && v >= 30 && v <= 43

        for (const row of deviceRows) {
            const rowD = parseDate(row.timestamp)
            const rowTime = rowD.getTime()
            const timeStr24h = rowD.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' })
            const dateStr = rowD.toLocaleDateString('th-TH', { day: '2-digit', month: 'short', timeZone: 'Asia/Bangkok' })
            const timeStr7d = `${dateStr} ${timeStr24h}`

            // 7 Days list (all logs within retention)
            if (isPlausibleBpm(row.avg_bpm)) hr7d.push({ time: timeStr7d, timestamp: row.timestamp, bpm: row.avg_bpm })
            if (isPlausibleTemp(row.temp)) temp7d.push({ time: timeStr7d, timestamp: row.timestamp, temp: row.temp })

            // 24 Hours list
            if (rowTime >= cutoff24h) {
                if (isPlausibleBpm(row.avg_bpm)) hr24h.push({ time: timeStr24h, timestamp: row.timestamp, bpm: row.avg_bpm })
                if (isPlausibleTemp(row.temp)) temp24h.push({ time: timeStr24h, timestamp: row.timestamp, temp: row.temp })
            }

            const isFall = row.fall && row.fall !== 'ปกติ' && row.fall !== 'unknown' && row.fall !== ''
            if (isFall && !prevIsFall) {
                const alertId = `fall-${patient.id}-${row.timestamp}`
                const existingRemote = alerts.find(a => a.id === alertId)
                const existingCurrent = currentState.alerts.find(a => a.id === alertId)

                if (!existingRemote) {
                    let alertType = 'การล้ม (Fall Detected)'
                    let category: 'emergency' | 'fall' | 'device' | 'vitals' = 'emergency'
                    let severity = 'ระดับวิกฤต (แดง)'
                    let severityClass: 'critical' | 'warning' | 'info' = 'critical'
                    let description = `ระบบตรวจพบ: ${row.fall}`

                    if (row.fall.includes('ผู้ป่วยล้ม') || row.fall.includes('คนไข้')) {
                        alertType = 'ผู้ป่วยล้ม (Patient Fall Detected)'
                        category = 'fall'
                        severity = 'ระดับวิกฤต (แดง)'
                        severityClass = 'critical'
                        description = `เซนเซอร์ตรวจพบเหตุการณ์: ${row.fall}`
                    } else if (row.fall.includes('ไม้เท้าล้ม')) {
                        alertType = 'ไม้เท้าล้ม / หล่นพื้น (Cane Dropped)'
                        category = 'device'
                        severity = 'ระดับการเตือน (เหลือง)'
                        severityClass = 'warning'
                        description = 'เซนเซอร์ตรวจพบ: ไม้เท้าล้มหรือหล่นพื้น (ผู้ป่วยอาจยังไม่ล้ม)'
                    }

                    alerts.unshift({
                        id: alertId,
                        patientId: patient.id,
                        patientName: patient.name,
                        type: alertType,
                        category: category as any,
                        severity: severity,
                        severityClass: severityClass,
                        status: existingCurrent?.status || 'รอดำเนินการ',
                        statusClass: existingCurrent?.statusClass || 'unresolved',
                        timestamp: row.timestamp,
                        description: description,
                        notes: existingCurrent?.notes || []
                    })
                }
            }
            if (isFall) {
                prevIsFall = true
                fallNormalStreak = 0
            } else if (++fallNormalStreak >= NORMAL_STREAK_TO_CLEAR) {
                prevIsFall = false
            }

            // ค่า BPM ที่ขาดหาย/อ่านไม่ได้ไม่ควรนับเป็น "ปกติ" (จะไปเคลียร์ episode ที่ยังไม่จบจริง)
            const hasValidBpm = Number.isFinite(row.avg_bpm) && row.avg_bpm > 0

            // ตรวจจับอัตราการเต้นของหัวใจผิดปกติ (สูงกว่าเกณฑ์)
            const isHrHigh = hasValidBpm && row.avg_bpm >= settings.heartRateThreshold.max
            if (isHrHigh && !prevIsHrHigh) {
                const alertId = `hr-high-${patient.id}-${row.timestamp}`
                const existingRemote = alerts.find(a => a.id === alertId)
                const existingCurrent = currentState.alerts.find(a => a.id === alertId)

                if (!existingRemote) {
                    alerts.unshift({
                        id: alertId,
                        patientId: patient.id,
                        patientName: patient.name,
                        type: 'หัวใจเต้นเร็วผิดปกติ (Tachycardia)',
                        category: 'vitals',
                        severity: 'ระดับการเตือน (เหลือง)',
                        severityClass: 'warning',
                        status: existingCurrent?.status || 'รอดำเนินการ',
                        statusClass: existingCurrent?.statusClass || 'unresolved',
                        timestamp: row.timestamp,
                        description: `อัตราการเต้นหัวใจสูงกว่าเกณฑ์: ${row.avg_bpm} BPM (เกณฑ์ปกติ ≤ ${settings.heartRateThreshold.max} BPM)`,
                        notes: existingCurrent?.notes || []
                    })
                }
            }
            if (isHrHigh) {
                prevIsHrHigh = true
                hrHighNormalStreak = 0
            } else if (hasValidBpm && ++hrHighNormalStreak >= NORMAL_STREAK_TO_CLEAR) {
                prevIsHrHigh = false
            }

            // ตรวจจับอัตราการเต้นของหัวใจต่ำกว่าเกณฑ์
            const isHrLow = hasValidBpm && row.avg_bpm <= settings.heartRateThreshold.min
            if (isHrLow && !prevIsHrLow) {
                const alertId = `hr-low-${patient.id}-${row.timestamp}`
                const existingRemote = alerts.find(a => a.id === alertId)
                const existingCurrent = currentState.alerts.find(a => a.id === alertId)

                if (!existingRemote) {
                    alerts.unshift({
                        id: alertId,
                        patientId: patient.id,
                        patientName: patient.name,
                        type: 'หัวใจเต้นช้าผิดปกติ (Bradycardia)',
                        category: 'vitals',
                        severity: 'ระดับการเตือน (เหลือง)',
                        severityClass: 'warning',
                        status: existingCurrent?.status || 'รอดำเนินการ',
                        statusClass: existingCurrent?.statusClass || 'unresolved',
                        timestamp: row.timestamp,
                        description: `อัตราการเต้นหัวใจต่ำกว่าเกณฑ์: ${row.avg_bpm} BPM (เกณฑ์ปกติ ≥ ${settings.heartRateThreshold.min} BPM)`,
                        notes: existingCurrent?.notes || []
                    })
                }
            }
            if (isHrLow) {
                prevIsHrLow = true
                hrLowNormalStreak = 0
            } else if (hasValidBpm && ++hrLowNormalStreak >= NORMAL_STREAK_TO_CLEAR) {
                prevIsHrLow = false
            }

            // ตรวจจับอุณหภูมิร่างกายสูงผิดปกติ (มีไข้สูง) — ค่าที่ขาดหาย/อ่านไม่ได้ไม่นับเป็น "ปกติ"
            const hasValidTemp = Number.isFinite(row.temp) && row.temp > 0
            const isTempHigh = hasValidTemp && row.temp >= settings.temperatureThreshold.max
            if (isTempHigh && !prevIsTempHigh) {
                const alertId = `temp-high-${patient.id}-${row.timestamp}`
                const existingRemote = alerts.find(a => a.id === alertId)
                const existingCurrent = currentState.alerts.find(a => a.id === alertId)

                if (!existingRemote) {
                    alerts.unshift({
                        id: alertId,
                        patientId: patient.id,
                        patientName: patient.name,
                        type: 'อุณหภูมิร่างกายสูงผิดปกติ (ไข้สูง)',
                        category: 'vitals',
                        severity: 'ระดับการเตือน (เหลือง)',
                        severityClass: 'warning',
                        status: existingCurrent?.status || 'รอดำเนินการ',
                        statusClass: existingCurrent?.statusClass || 'unresolved',
                        timestamp: row.timestamp,
                        description: `อุณหภูมิร่างกายสูง: ${row.temp}°C (เกณฑ์ปกติ ≤ ${settings.temperatureThreshold.max}°C)`,
                        notes: existingCurrent?.notes || []
                    })
                }
            }
            if (isTempHigh) {
                prevIsTempHigh = true
                tempHighNormalStreak = 0
            } else if (hasValidTemp && ++tempHighNormalStreak >= NORMAL_STREAK_TO_CLEAR) {
                prevIsTempHigh = false
            }
        }

        // Update patient properties based on latest row
        if (deviceRows.length > 0) {
            const latestRow = deviceRows[deviceRows.length - 1]
            patient.location = {
                lat: latestRow.lat,
                lng: latestRow.lng,
                label: `พิกัดล่าสุด: ${latestRow.lat.toFixed(4)}, ${latestRow.lng.toFixed(4)}`
            }
            patient.lastSync = latestRow.timestamp
            const diffMs = Date.now() - parseDate(latestRow.timestamp).getTime()
            patient.isActive = !isNaN(diffMs) && diffMs <= (10 * 60 * 1000)
            patients[patientIndex] = patient
        }

        healthData[patient.id] = {
            ...healthData[patient.id],
            heartRate: { 
                ...healthData[patient.id]?.heartRate,
                '24h': hr24h,
                '7d': hr7d,
                '30d': hr7d
            },
            temperature: { 
                ...healthData[patient.id]?.temperature,
                '24h': temp24h,
                '7d': temp7d,
                '30d': temp7d
            }
        }
    }

    alerts.sort((a, b) => parseDate(b.timestamp).getTime() - parseDate(a.timestamp).getTime())

    return { patients, healthData, alerts }
}

