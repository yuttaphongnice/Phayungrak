import { createContext, useContext, useReducer, useCallback, useEffect, ReactNode } from 'react'
import { defaultSettings, nowAsStoredTimestamp } from '../utils'
import type { AppState, AppAction, PatientHealthData } from '../types'
import { mapSheetsToAppState } from '../services/dataMapper'

interface AppContextType {
    state: AppState
    dispatch: React.Dispatch<AppAction>
    addToast: (message: string, type?: 'success' | 'error' | 'info') => void
}

const AppContext = createContext<AppContextType | null>(null)

const initialState: AppState = {
    isAuthenticated: false,
    patients: [],
    selectedPatientId: '',
    alerts: [],
    devices: [],
    settings: defaultSettings,
    healthData: {},
    toasts: [],
}

function appReducer(state: AppState, action: AppAction): AppState {
    switch (action.type) {
        case 'LOGIN': {
            if (action.payload) {
                const updatedSettings = {
                    ...state.settings,
                    adminProfile: {
                        ...state.settings.adminProfile,
                        email: action.payload.email || state.settings.adminProfile.email,
                        name: action.payload.name || state.settings.adminProfile.name || '',
                        role: action.payload.role !== undefined ? action.payload.role : state.settings.adminProfile.role,
                        status: action.payload.status || 'active',
                    },
                }
                return { ...state, isAuthenticated: true, settings: updatedSettings }
            }
            return { ...state, isAuthenticated: true }
        }

        case 'LOGOUT':
            return { ...state, isAuthenticated: false }

        case 'SELECT_PATIENT':
            return { ...state, selectedPatientId: action.payload }

        case 'ADD_PATIENT':
            return {
                ...state,
                patients: [...state.patients, action.payload],
            }

        case 'UPDATE_PATIENT': {
            const updated = state.patients.map(p =>
                p.id === action.payload.id ? { ...p, ...action.payload } : p
            )
            return { ...state, patients: updated }
        }

        case 'DELETE_PATIENT': {
            const updated = state.patients.filter(p => p.id !== action.payload)
            // Fix selectedPatientId if deleted patient was selected
            const nextSelectedId = state.selectedPatientId === action.payload
                ? (updated.length > 0 ? updated[0].id : '')
                : state.selectedPatientId

            return { ...state, patients: updated, selectedPatientId: nextSelectedId }
        }

        case 'UPDATE_MEDICAL': {
            const updated = state.patients.map(p =>
                p.id === action.payload.patientId
                    ? { ...p, medical: { ...p.medical, ...action.payload.medical } }
                    : p
            )
            return { ...state, patients: updated }
        }

        case 'UPDATE_ALERT_STATUS': {
            const updated = state.alerts.map(a =>
                a.id === action.payload.id
                    ? { ...a, status: action.payload.status, statusClass: action.payload.statusClass }
                    : a
            )
            return { ...state, alerts: updated }
        }

        case 'ADD_ALERT_NOTE': {
            const updated = state.alerts.map(a =>
                a.id === action.payload.alertId
                    ? { ...a, notes: [...a.notes, { text: action.payload.text, time: nowAsStoredTimestamp(), by: action.payload.by }] }
                    : a
            )
            return { ...state, alerts: updated }
        }

        case 'UPDATE_SETTINGS':
            return { ...state, settings: { ...state.settings, ...action.payload } }

        case 'ADD_TOAST':
            return { ...state, toasts: [...state.toasts, action.payload] }

        case 'REMOVE_TOAST':
            return { ...state, toasts: state.toasts.filter(t => t.id !== action.payload) }

        case 'SYNC_DATA_ROWS': {
            const mappedData = mapSheetsToAppState(action.payload.rows, action.payload.remotePatients, action.payload.remoteAlerts, state)
            return {
                ...state,
                patients: mappedData.patients,
                healthData: mappedData.healthData,
                alerts: mappedData.alerts,
            }
        }

        default:
            return state
    }
}

const SAVED_SETTINGS_KEY = 'phayungrak_settings'
const SAVED_AUTH_KEY = 'phayungrak_auth'
const SAVED_DATA_KEY = 'phayungrak_data'

function getInitialState(): AppState {
    let savedSettings = defaultSettings
    let savedAuth = false
    let savedPatients: any[] = []
    let savedAlerts: any[] = []

    try {
        const item = localStorage.getItem(SAVED_SETTINGS_KEY) || localStorage.getItem('payungrak_settings')
        if (item) {
            savedSettings = JSON.parse(item)
        }

        const authItem = localStorage.getItem(SAVED_AUTH_KEY) || localStorage.getItem('payungrak_auth')
        if (authItem) {
            savedAuth = JSON.parse(authItem)
        }

        const dataItem = localStorage.getItem(SAVED_DATA_KEY) || localStorage.getItem('payungrak_data')
        if (dataItem) {
            const parsedData = JSON.parse(dataItem)
            if (parsedData.patients) savedPatients = parsedData.patients
            if (parsedData.alerts) savedAlerts = parsedData.alerts
        }
    } catch (e) {
        console.error('Failed to load data from localStorage', e)
    }

    return {
        ...initialState,
        settings: savedSettings,
        isAuthenticated: savedAuth,
        patients: savedPatients,
        alerts: savedAlerts,
    }
}

export function AppProvider({ children }: { children: ReactNode }) {
    const [state, dispatch] = useReducer(appReducer, undefined, getInitialState)

    useEffect(() => {
        if (state.settings.theme === 'dark') {
            document.documentElement.classList.add('dark')
        } else {
            document.documentElement.classList.remove('dark')
        }
    }, [state.settings.theme])

    useEffect(() => {
        try {
            localStorage.setItem(SAVED_SETTINGS_KEY, JSON.stringify(state.settings))
        } catch (e) {
            console.error('Failed to save settings to localStorage', e)
        }
    }, [state.settings])

    useEffect(() => {
        try {
            localStorage.setItem(SAVED_AUTH_KEY, JSON.stringify(state.isAuthenticated))
        } catch (e) {
            console.error('Failed to save auth to localStorage', e)
        }
    }, [state.isAuthenticated])

    useEffect(() => {
        try {
            localStorage.setItem(SAVED_DATA_KEY, JSON.stringify({
                patients: state.patients,
                alerts: state.alerts
            }))
        } catch (e) {
            console.error('Failed to save data to localStorage', e)
        }
    }, [state.patients, state.alerts])

    const addToast = useCallback((message: string, type: 'success' | 'error' | 'info' = 'success') => {
        const id = Date.now() + Math.random()
        dispatch({ type: 'ADD_TOAST', payload: { id, message, type } })
        setTimeout(() => dispatch({ type: 'REMOVE_TOAST', payload: id }), 3000)
    }, [])

    return (
        <AppContext.Provider value={{ state, dispatch, addToast }}>
            {children}
        </AppContext.Provider>
    )
}

export function useApp() {
    const context = useContext(AppContext)
    if (!context) throw new Error('useApp must be used within AppProvider')
    return context
}

export function useSelectedPatient() {
    const { state } = useApp()
    return state.patients.find(p => p.id === state.selectedPatientId) || state.patients[0]
}

export function usePatientHealth(patientId: string) {
    const { state } = useApp()
    return state.healthData[patientId] || null
}
