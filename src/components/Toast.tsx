import { useApp } from '../context/AppContext'
import { CheckCircle, AlertTriangle, XCircle, Info, X } from 'lucide-react'

const iconMap = {
    success: CheckCircle,
    error: XCircle,
    warning: AlertTriangle,
    info: Info,
}

const colorMap = {
    success: 'bg-green-50 dark:bg-green-900/30 border-green-200 dark:border-green-800/50 text-green-800 dark:text-green-300',
    error: 'bg-red-50 dark:bg-red-900/30 border-red-200 dark:border-red-800/50 text-red-800 dark:text-red-300',
    warning: 'bg-yellow-50 dark:bg-yellow-900/30 border-yellow-200 dark:border-yellow-800/50 text-yellow-800 dark:text-yellow-300',
    info: 'bg-blue-50 dark:bg-blue-900/30 border-blue-200 dark:border-blue-800/50 text-blue-800 dark:text-blue-300',
}

const iconColorMap = {
    success: 'text-green-500',
    error: 'text-red-500',
    warning: 'text-yellow-500',
    info: 'text-blue-500',
}

export default function ToastContainer() {
    const { state, dispatch } = useApp()

    return (
        <div className="fixed bottom-4 right-4 z-[200] space-y-2" role="region" aria-label="การแจ้งเตือน">
            {state.toasts.map(toast => {
                const Icon = iconMap[toast.type] || Info
                return (
                    <div
                        key={toast.id}
                        role="alert"
                        aria-live="polite"
                        className={`flex items-center gap-3 px-4 py-3 rounded-xl border shadow-lg animate-slideIn min-w-[280px] ${colorMap[toast.type] || colorMap.info}`}
                    >
                        <Icon size={20} className={iconColorMap[toast.type] || iconColorMap.info} />
                        <span className="text-sm font-medium flex-1">{toast.message}</span>
                        <button
                            onClick={() => dispatch({ type: 'REMOVE_TOAST', payload: toast.id })}
                            aria-label="ปิดการแจ้งเตือน"
                            className="hover:opacity-70 text-current"
                        >
                            <X size={16} />
                        </button>
                    </div>
                )
            })}
        </div>
    )
}
