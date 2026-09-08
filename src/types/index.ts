import { BleRow } from '../services/googleSheetsService'

// ===== Core Types =====

export interface EmergencyContact {
    name: string
    phone: string
    relation: string
}

export interface Location {
    lat: number
    lng: number
    label: string
}

export interface Medical {
    conditions: string[]
    medications: string[]
    allergies: string[]
    notes: string
}

export interface Patient {
    id: string
    name: string
    age: number
    gender: string
    bloodType: string
    emergencyContact: EmergencyContact
    address: string
    medical: Medical
    mac: string
    isActive: boolean
    lastSync: string
    location: Location
}

// ===== Health Data Types =====

export interface TimeSeriesEntry {
    time: string
    timestamp: string
    [key: string]: string | number
}

export interface HeartRateEntry extends TimeSeriesEntry {
    bpm: number
}

export interface TemperatureEntry extends TimeSeriesEntry {
    temp: number
}

export type TimeRange = '24h' | '7d' | '30d'

export interface PatientHealthData {
    heartRate: Record<TimeRange, HeartRateEntry[]>
    temperature: Record<TimeRange, TemperatureEntry[]>
}

export type HealthDataMap = Record<string, PatientHealthData>

// ===== Alert Types =====

export interface AlertNote {
    text: string
    time: string
    by?: string
}

export type SeverityClass = 'critical' | 'warning' | 'info'
export type StatusClass = 'unresolved' | 'pending' | 'resolved'

export interface Alert {
    id: string
    patientId: string
    patientName: string
    type: string
    category: string
    severity: string
    severityClass: SeverityClass
    status: string
    statusClass: StatusClass
    timestamp: string
    description: string
    notes: AlertNote[]
}

// ===== Device Types =====

export interface Device {
    id: string
    patientId: string
    status: 'online' | 'offline'
    battery: number
    firmware: string
}

// ===== Settings Types =====

export interface AdminProfile {
    name: string
    email: string
    phone?: string
    role?: string
    status?: string
}

export interface AdminAccount {
    id: string
    name: string
    email: string
    role: 'admin' | 'doctor' | 'nurse' | 'viewer'
    status: 'active' | 'inactive'
    createdAt?: string
}


export interface AppSettings {
    theme: 'light' | 'dark'
    language: string
    heartRateThreshold: { min: number; max: number; criticalMax?: number }
    temperatureThreshold: { min: number; max: number; criticalHigh?: number }
    adminProfile: AdminProfile
    dataRetentionDays?: number
}

// ===== Toast =====

export interface Toast {
    id: number
    message: string
    type: 'success' | 'error' | 'info'
}

// ===== App State =====

export interface AppState {
    isAuthenticated: boolean
    patients: Patient[]
    selectedPatientId: string
    alerts: Alert[]
    devices: Device[]
    settings: AppSettings
    healthData: HealthDataMap
    toasts: Toast[]
}

export type AppAction =
    | { type: 'LOGIN'; payload?: { email?: string; name?: string; role?: string; status?: string } }
    | { type: 'LOGOUT' }
    | { type: 'SELECT_PATIENT'; payload: string }
    | { type: 'ADD_PATIENT'; payload: Patient }
    | { type: 'UPDATE_PATIENT'; payload: Partial<Patient> & { id: string } }
    | { type: 'DELETE_PATIENT'; payload: string }
    | { type: 'UPDATE_MEDICAL'; payload: { patientId: string; medical: Partial<Medical> } }
    | { type: 'UPDATE_ALERT_STATUS'; payload: { id: string; status: string; statusClass: StatusClass } }
    | { type: 'ADD_ALERT_NOTE'; payload: { alertId: string; text: string; by?: string } }
    | { type: 'UPDATE_SETTINGS'; payload: Partial<AppSettings> }
    | { type: 'ADD_TOAST'; payload: { id: number; message: string; type: 'success' | 'error' | 'info' } }
    | { type: 'REMOVE_TOAST'; payload: number }
    | { type: 'SYNC_DATA_ROWS'; payload: { rows: BleRow[]; remotePatients: any[]; remoteAlerts: any[] } }
