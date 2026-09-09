import type { HealthDataMap, AppSettings } from './types'

export const defaultSettings: AppSettings = {
    theme: 'light',
    language: 'th',
    heartRateThreshold: { min: 50, max: 110, criticalMax: 130 },
    temperatureThreshold: { min: 35.5, max: 37.5, criticalHigh: 38.5 },
    adminProfile: {
        name: 'ผู้ดูแลระบบ',
        email: 'admin@phayungrak.com',
        phone: '+66 812345678',
        role: 'ผู้ดูแลระบบ',
        status: 'active',
    },
    dataRetentionDays: 15,
}

/** Escape a value for safe use as one CSV field: quotes commas/quotes/newlines, and
 * neutralizes a leading =/+/-/@ so Excel/Sheets doesn't execute it as a formula. */
export function csvField(value: unknown): string {
    let s = String(value ?? '')
    if (/^[=+\-@]/.test(s)) s = `'${s}`
    if (/[",\n]/.test(s)) s = `"${s.replace(/"/g, '""')}"`
    return s
}

export function getUserInitials(name?: string, email?: string): string {
    if (name && name.trim()) {
        const trimmed = name.trim()
        const parts = trimmed.split(/\s+/)
        if (parts.length >= 2) {
            return (parts[0][0] + parts[1][0]).toUpperCase()
        }
        // If English
        if (/^[A-Za-z]/.test(trimmed)) {
            return trimmed.slice(0, 2).toUpperCase()
        }
        // Thai string: take first 2-3 chars (e.g. 'หมอ' or 'หม')
        return trimmed.length >= 3 ? trimmed.slice(0, 3) : trimmed
    }
    if (email && email.trim()) {
        const prefix = email.split('@')[0]
        if (prefix.length >= 2) {
            return prefix.slice(0, 2).toUpperCase()
        }
        return prefix.toUpperCase()
    }
    return 'AD'
}

export function calculateHealthScore(patientId: string, healthDataMap: HealthDataMap, settings: AppSettings): number {
    const data = healthDataMap[patientId]
    if (!data) return 0

    let score = 100
    const hr = data.heartRate['24h'] || []
    const temp = data.temperature['24h'] || []

    const hrMin = settings.heartRateThreshold.min
    const hrMax = settings.heartRateThreshold.max
    const tempMin = settings.temperatureThreshold.min
    const tempMax = settings.temperatureThreshold.max

    if (hr.length > 0) {
        const latestHR = hr[hr.length - 1].bpm
        if (latestHR > hrMax || latestHR < hrMin) score -= 35
    }

    if (temp.length > 0) {
        const latestTemp = temp[temp.length - 1].temp
        if (latestTemp > tempMax || latestTemp < tempMin) score -= 35
    }

    return Math.max(0, Math.min(100, score))
}

// Thailand does not observe daylight saving, so its UTC offset is always fixed.
const BANGKOK_OFFSET_MS = 7 * 60 * 60 * 1000

export function parseDate(input?: string | number | Date | null): Date {
    if (!input) return new Date()
    if (input instanceof Date) return input
    if (typeof input === 'number') return new Date(input)

    if (typeof input === 'string') {
        const trimmed = input.trim()
        if (!trimmed) return new Date()

        // Purely numeric timestamp in milliseconds (e.g. "1788518403059")
        if (/^\d{10,}$/.test(trimmed)) {
            return new Date(Number(trimmed))
        }

        // Remove trailing 'Z' or timezone offsets (e.g. +07:00, +00:00, -05:00)
        // because the sensor and backend stamp rows with Thailand wall-clock time but
        // mislabel it with a UTC/offset marker. Interpret the remaining digits as
        // Asia/Bangkok time explicitly (rather than the viewer's own device timezone)
        // so the resulting instant is correct no matter where/how the site is opened.
        const withoutTz = trimmed
            .replace(/Z$/i, '')
            .replace(/[+-]\d{2}:\d{2}$/, '')
            .replace(/[+-]\d{4}$/, '')

        // Time part is optional so a bare "YYYY-MM-DD" (e.g. from <input type="date">) is
        // treated as Bangkok midnight — consistent with full timestamps, so date-range
        // filters compare against the same offset-corrected instant as alert timestamps.
        const match = withoutTz.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?)?/)
        if (match) {
            const [, y, mo, d, h, mi, s, ms] = match
            const asUtcMs = Date.UTC(
                Number(y), Number(mo) - 1, Number(d),
                Number(h || 0), Number(mi || 0), Number(s || 0),
                Number((ms || '0').padEnd(3, '0'))
            )
            return new Date(asUtcMs - BANGKOK_OFFSET_MS)
        }

        const parsed = new Date(withoutTz)
        if (!isNaN(parsed.getTime())) {
            return parsed
        }
    }

    const fallback = new Date(input as any)
    return isNaN(fallback.getTime()) ? new Date() : fallback
}

/**
 * ใช้แทน `new Date().toISOString()` ทุกครั้งที่จะสร้าง timestamp "ตอนนี้" เพื่อเก็บ/ส่งไปที่อื่น
 * (เช่น เวลาโน้ต, createdAt, lastSeen) — คืนค่าสตริงในรูปแบบเดียวกับที่ sensor/backend ใช้อยู่แล้ว
 * (เวลา Asia/Bangkok ที่ติด 'Z' ผิดๆ) เพื่อให้ parseDate() แปลงกลับมาถูกต้องเป๊ะเมื่อถูกอ่านอีกครั้ง
 * ถ้าใช้ new Date().toISOString() ตรงๆ (UTC จริง) parseDate จะหักออกอีก 7 ชม. ทำให้ค่าเพี้ยน
 */
export function nowAsStoredTimestamp(): string {
    return new Date(Date.now() + BANGKOK_OFFSET_MS).toISOString()
}

export function timeAgo(isoString: string): string {
    const d = parseDate(isoString)
    if (isNaN(d.getTime())) return '-'
    const diff = Date.now() - d.getTime()
    // If future or within 1 minute due to slight clock difference, treat as 'เมื่อสักครู่'
    if (diff < 60000) return 'เมื่อสักครู่'
    const minutes = Math.floor(diff / 60000)
    if (minutes < 1) return 'เมื่อสักครู่'
    if (minutes < 60) return `${minutes} นาทีที่แล้ว`
    const hours = Math.floor(minutes / 60)
    if (hours < 24) return `${hours} ชั่วโมงที่แล้ว`
    const days = Math.floor(hours / 24)
    return `${days} วันที่แล้ว`
}

export function formatDateTime(isoString: string): string {
    const d = parseDate(isoString)
    if (isNaN(d.getTime())) return isoString
    return d.toLocaleDateString('th-TH', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Asia/Bangkok',
    })
}

/** Chart X-axis tick label: "HH:mm" within a day, "DD MMM HH:mm" once the visible range spans more than a day. */
export function formatChartTick(ts: number, spanMs: number): string {
    const d = new Date(ts)
    if (spanMs > 24 * 60 * 60 * 1000) {
        return d.toLocaleString('th-TH', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' })
    }
    return d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' })
}

export interface ChartDivider {
    pos: number
    fromTime: string
    toTime: string
}

export interface ChartTick {
    pos: number
    label: string
}

export interface ChartSeriesResult {
    points: Array<{ pos: number; ts: number; time: string; [key: string]: any }>
    dividers: ChartDivider[]
    ticks: ChartTick[]
}

/**
 * Turns a time-series (entries carrying `time`/`timestamp`) into recharts-ready points laid out
 * on a compressed "session" axis instead of a literal time scale.
 *
 * Four things happen along the way:
 * - Sessions are split first: raw points more than `gapMinutes` apart belong to different walks,
 *   and everything below (bucket sizing, smoothing) is done per-session so a short walk isn't
 *   starved of points just because some other session elsewhere in the range is much longer.
 * - Downsampling: the sensor reports every ~10s while the cane is held, so a 30-minute walk is
 *   ~180 raw points — on any chart width that's an unreadable solid block. Each session gets a
 *   bucket size sized to its own share of the `maxPoints` budget (with a floor so short sessions
 *   still render a proper curve, not a jagged 3-point zigzag), and points are averaged per bucket.
 * - Smoothing: a light moving average over neighbouring buckets (never crossing into another
 *   session) irons out the sensor's own reading-to-reading jitter so the line reads as a smooth
 *   trend rather than a saw-tooth, without hiding a real sustained spike (like a fall or fever).
 * - Gap compression: consecutive sessions are joined back-to-back (like a stock chart skipping
 *   non-trading hours) with a small fixed-width `divider` between them instead of spacing them
 *   apart by their real (often huge) time gap, so every session gets to show its actual shape.
 *   The real gap isn't hidden, just not drawn to scale — each `divider` carries the real
 *   fromTime/toTime labels so the caller can render a marker explaining the skip.
 *
 * `ticks` gives one labeled tick per session (its first point), plus the very last point, so the
 * X-axis reads real clock times even though the underlying `pos` values are just a layout device.
 */
export function buildChartSeries<T extends { time: string; timestamp: string }>(
    entries: T[],
    valueKey: string,
    gapMinutes = 15,
    maxPoints = 180
): ChartSeriesResult {
    if (entries.length === 0) return { points: [], dividers: [], ticks: [] }

    const raw = entries
        .map(e => ({ ts: parseDate(e.timestamp).getTime(), value: Number((e as any)[valueKey]) }))
        .sort((a, b) => a.ts - b.ts)

    const totalSpan = raw[raw.length - 1].ts - raw[0].ts
    const gapMs = gapMinutes * 60 * 1000

    // Split into contiguous sessions before any bucketing/smoothing.
    const segments: Array<typeof raw> = []
    for (const p of raw) {
        const current = segments[segments.length - 1]
        if (current && p.ts - current[current.length - 1].ts > gapMs) segments.push([p])
        else if (current) current.push(p)
        else segments.push([p])
    }

    const MIN_POINTS_PER_SESSION = 24 // enough that even a short walk draws a smooth curve, not a zigzag
    const segmentDuration = (seg: typeof raw) => seg[seg.length - 1].ts - seg[0].ts || 10_000
    const totalDuration = segments.reduce((sum, seg) => sum + segmentDuration(seg), 0)

    const bucketedSessions = segments.map(seg => {
        const duration = segmentDuration(seg)
        const share = Math.round((duration / totalDuration) * maxPoints)
        const targetPoints = Math.min(seg.length, Math.max(MIN_POINTS_PER_SESSION, share))
        const bucketMs = Math.max(10_000, Math.ceil(duration / targetPoints)) // never finer than the sensor's own ~10s interval

        const buckets: Array<{ sumTs: number; sumVal: number; count: number }> = []
        let currentKey: number | null = null
        for (const p of seg) {
            const key = Math.floor(p.ts / bucketMs)
            if (key !== currentKey) {
                buckets.push({ sumTs: 0, sumVal: 0, count: 0 })
                currentKey = key
            }
            const bucket = buckets[buckets.length - 1]
            bucket.sumTs += p.ts
            bucket.sumVal += p.value
            bucket.count += 1
        }
        const avgBuckets = buckets.map(b => ({ ts: Math.round(b.sumTs / b.count), value: b.sumVal / b.count }))

        // 3-bucket moving average, clamped at the session's own edges — smooths sensor jitter
        // without blending values across a real gap into another session.
        return avgBuckets.map((b, i) => {
            const window = avgBuckets.slice(Math.max(0, i - 1), Math.min(avgBuckets.length, i + 2))
            const meanVal = window.reduce((sum, w) => sum + w.value, 0) / window.length
            // Keep sub-unit precision here (rounded only enough to avoid float noise) so the line
            // still reads its natural small variation instead of collapsing into flat integer steps.
            // Callers round for display (BPM to a whole number, temperature to 1 decimal).
            return { ts: b.ts, value: Math.round(meanVal * 100) / 100 }
        })
    })

    const nominalBucketMs = Math.max(10_000, Math.ceil(totalDuration / maxPoints))
    const dividerWidth = nominalBucketMs * 4 // fixed layout width for a gap marker, regardless of the real gap's duration

    const points: ChartSeriesResult['points'] = []
    const dividers: ChartDivider[] = []
    const ticks: ChartTick[] = []
    let pos = 0

    for (let s = 0; s < bucketedSessions.length; s++) {
        const session = bucketedSessions[s]

        if (s > 0) {
            const fromTime = points[points.length - 1].time
            const toTime = formatChartTick(session[0].ts, totalSpan)
            pos += dividerWidth
            dividers.push({ pos, fromTime, toTime })
            points.push({ pos, ts: (points[points.length - 1].ts + session[0].ts) / 2, time: '', [valueKey]: null })
        }

        let prevTsInSession: number | null = null
        for (let i = 0; i < session.length; i++) {
            const bucket = session[i]
            if (prevTsInSession !== null) pos += bucket.ts - prevTsInSession // proportional spacing within a session, so its own shape stays honest
            const label = formatChartTick(bucket.ts, totalSpan)
            if (i === 0) ticks.push({ pos, label })
            points.push({ pos, ts: bucket.ts, time: label, [valueKey]: bucket.value })
            prevTsInSession = bucket.ts
        }
    }

    const lastPoint = points[points.length - 1]
    if (lastPoint && ticks[ticks.length - 1]?.pos !== lastPoint.pos) {
        ticks.push({ pos: lastPoint.pos, label: lastPoint.time })
    }

    return { points, dividers, ticks }
}

export type DeviceOnlineStatus = 'online' | 'idle' | 'offline'

export interface DeviceStatusInfo {
    status: DeviceOnlineStatus
    label: string
    colorClass: string
    badgeBg: string
    badgeText: string
    dotColor: string
    pulse: boolean
    timeAgoText: string
}

export function getPatientOnlineStatus(patient: { mac?: string; lastSync?: string; isActive?: boolean }, timeoutMinutes: number = 10): DeviceStatusInfo {
    if (!patient.mac) {
        return {
            status: 'offline',
            label: 'ยังไม่ผูกอุปกรณ์',
            colorClass: 'text-slate-400',
            badgeBg: 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700',
            badgeText: 'text-slate-500 dark:text-slate-400',
            dotColor: 'bg-slate-400',
            pulse: false,
            timeAgoText: 'ไม่มีอุปกรณ์'
        }
    }

    if (!patient.lastSync) {
        return {
            status: 'offline',
            label: 'ออฟไลน์',
            colorClass: 'text-slate-400',
            badgeBg: 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700',
            badgeText: 'text-slate-500 dark:text-slate-400',
            dotColor: 'bg-slate-400',
            pulse: false,
            timeAgoText: 'ไม่พบสัญญาณ'
        }
    }

    const lastTime = parseDate(patient.lastSync).getTime()
    if (isNaN(lastTime)) {
        return {
            status: 'offline',
            label: 'ออฟไลน์',
            colorClass: 'text-slate-400',
            badgeBg: 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700',
            badgeText: 'text-slate-500 dark:text-slate-400',
            dotColor: 'bg-slate-400',
            pulse: false,
            timeAgoText: 'ไม่พบสัญญาณ'
        }
    }

    const diffMinutes = (Date.now() - lastTime) / (60 * 1000)

    // Online if synced within timeoutMinutes (default 10 mins)
    if (diffMinutes <= timeoutMinutes) {
        return {
            status: 'online',
            label: 'ออนไลน์',
            colorClass: 'text-emerald-500',
            badgeBg: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border-emerald-200/60 dark:border-emerald-800/40',
            badgeText: 'text-emerald-700 dark:text-emerald-300',
            dotColor: 'bg-emerald-500',
            pulse: true,
            timeAgoText: timeAgo(patient.lastSync)
        }
    }

    // Idle if between timeoutMinutes and 60 mins
    if (diffMinutes <= 60) {
        return {
            status: 'idle',
            label: 'สัญญาณขาดหาย',
            colorClass: 'text-amber-500',
            badgeBg: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300 border-amber-200/60 dark:border-amber-800/40',
            badgeText: 'text-amber-700 dark:text-amber-300',
            dotColor: 'bg-amber-500',
            pulse: false,
            timeAgoText: `${Math.floor(diffMinutes)} นาทีที่แล้ว`
        }
    }

    // Offline if more than 60 mins
    return {
        status: 'offline',
        label: 'ออฟไลน์',
        colorClass: 'text-slate-400',
        badgeBg: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 border-slate-200 dark:border-slate-700',
        badgeText: 'text-slate-500 dark:text-slate-400',
        dotColor: 'bg-slate-400',
        pulse: false,
        timeAgoText: timeAgo(patient.lastSync)
    }
}


