import { useEffect, useState, useRef } from 'react'
import { useApp } from '../context/AppContext'
import { fetchBleRows, fetchPatientsFromSheets, fetchAlertsFromSheets } from '../services/googleSheetsService'

export function useDataSync(intervalMs = 30000) { // Default 30s polling
    const { state, dispatch } = useApp()
    const [isSyncing, setIsSyncing] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const isFetchingRef = useRef(false)

    useEffect(() => {
        let mounted = true

        async function sync() {
            if (!mounted || isFetchingRef.current || !state.isAuthenticated) return

            isFetchingRef.current = true
            setIsSyncing(true)
            setError(null)

            try {
                const [rows, patients, alerts] = await Promise.all([
                    fetchBleRows(),
                    fetchPatientsFromSheets(),
                    fetchAlertsFromSheets()
                ])
                if (rows && Array.isArray(rows) && mounted) {
                    dispatch({
                        type: 'SYNC_DATA_ROWS',
                        payload: { rows, remotePatients: patients || [], remoteAlerts: alerts || [] }
                    })
                }
            } catch (err) {
                console.error('Sync failed', err)
                if (mounted) setError(err instanceof Error ? err.message : 'Unknown error')
            } finally {
                if (mounted) setIsSyncing(false)
                isFetchingRef.current = false
            }
        }

        sync()

        const timer = setInterval(sync, intervalMs)
        return () => {
            mounted = false
            clearInterval(timer)
        }
    }, [dispatch, intervalMs, state.isAuthenticated])

    return { isSyncing, error }
}
