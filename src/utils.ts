import type { HealthDataMap, AppSettings } from './types'

export const defaultSettings: AppSettings = {
    theme: 'light',
    language: 'th',
    heartRateThreshold: { min: 50, max: 110 },
    temperatureThreshold: { min: 35.5, max: 37.5 },
    adminProfile: {
        name: 'ผู้ดูแลระบบ',
        email: 'admin@phayungrak.com',
        phone: '+66 812345678',
        role: 'ผู้ดูแลระบบ',
        status: 'active',
    },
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

export function timeAgo(isoString: string): string {
    const diff = Date.now() - new Date(isoString).getTime()
    const minutes = Math.floor(diff / 60000)
    if (minutes < 1) return 'เมื่อสักครู่'
    if (minutes < 60) return `${minutes} นาทีที่แล้ว`
    const hours = Math.floor(minutes / 60)
    if (hours < 24) return `${hours} ชั่วโมงที่แล้ว`
    const days = Math.floor(hours / 24)
    return `${days} วันที่แล้ว`
}

export function formatDateTime(isoString: string): string {
    const d = new Date(isoString)
    if (isNaN(d.getTime())) return isoString
    return d.toLocaleDateString('th-TH', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    })
}

