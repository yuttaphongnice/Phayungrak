import { useState, useRef, useCallback, useId } from 'react'
import { motion, AnimatePresence } from 'framer-motion'

type TooltipProps = {
    label: string
    children: React.ReactElement
    position?: 'top' | 'bottom' | 'left' | 'right'
    delay?: number
}

export default function Tooltip({ label, children, position = 'bottom', delay = 500 }: TooltipProps) {
    const [visible, setVisible] = useState(false)
    const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
    const tooltipId = useId()

    const show = useCallback(() => {
        timeoutRef.current = setTimeout(() => setVisible(true), delay)
    }, [delay])

    const hide = useCallback(() => {
        if (timeoutRef.current) clearTimeout(timeoutRef.current)
        setVisible(false)
    }, [])

    const positionClasses: Record<string, string> = {
        top: 'bottom-full left-1/2 -translate-x-1/2 mb-2',
        bottom: 'top-full left-1/2 -translate-x-1/2 mt-2',
        left: 'right-full top-1/2 -translate-y-1/2 mr-2',
        right: 'left-full top-1/2 -translate-y-1/2 ml-2',
    }

    const originMap: Record<string, string> = {
        top: 'origin-bottom',
        bottom: 'origin-top',
        left: 'origin-right',
        right: 'origin-left',
    }

    return (
        <div
            className="relative inline-flex"
            onMouseEnter={show}
            onMouseLeave={hide}
            onFocus={show}
            onBlur={hide}
        >
            <div aria-describedby={visible ? tooltipId : undefined}>
                {children}
            </div>
            <AnimatePresence>
                {visible && (
                    <motion.div
                        id={tooltipId}
                        role="tooltip"
                        initial={{ opacity: 0, scale: 0.85 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.85 }}
                        transition={{ duration: 0.15, ease: 'easeOut' }}
                        className={`absolute z-[300] px-2.5 py-1.5 text-xs font-medium text-white bg-slate-800 dark:bg-slate-200 dark:text-slate-800 rounded-lg shadow-lg whitespace-nowrap pointer-events-none ${positionClasses[position]} ${originMap[position]}`}
                    >
                        {label}
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    )
}
