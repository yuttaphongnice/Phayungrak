import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Scroll-wheel zoom state for a Recharts numeric-axis chart: scroll up over the chart to zoom
 * in, scroll down to zoom out, both centered on the current view's midpoint. `fullDomain` is the
 * [min, max] of the caller's XAxis dataKey (e.g. `pos` from buildChartSeries) — pass null while
 * there's no data yet.
 *
 * The listener is attached natively (not via React's onWheel) so `preventDefault()` reliably
 * stops the page from scrolling while the cursor is over the chart — some browsers register
 * React's synthetic wheel handler as passive, which silently ignores preventDefault.
 */
export function useChartZoom(fullDomain: [number, number] | null) {
    const containerRef = useRef<HTMLDivElement>(null)
    const [zoomDomain, setZoomDomain] = useState<[number, number] | null>(null)

    useEffect(() => {
        const el = containerRef.current
        if (!el || !fullDomain) return

        const handleWheel = (e: WheelEvent) => {
            e.preventDefault()
            setZoomDomain(prev => {
                const [fullLo, fullHi] = fullDomain
                const fullSpan = fullHi - fullLo
                if (fullSpan <= 0) return prev

                const [curLo, curHi] = prev ?? fullDomain
                const span = curHi - curLo
                const factor = e.deltaY > 0 ? 1.25 : 0.8 // scroll down = zoom out, scroll up = zoom in
                const minSpan = fullSpan * 0.02 // don't zoom in past ~2% of the full range
                const newSpan = Math.min(fullSpan, Math.max(minSpan, span * factor))

                const center = (curLo + curHi) / 2
                let newLo = center - newSpan / 2
                let newHi = center + newSpan / 2
                if (newLo < fullLo) { newHi += fullLo - newLo; newLo = fullLo }
                if (newHi > fullHi) { newLo -= newHi - fullHi; newHi = fullHi }
                newLo = Math.max(fullLo, newLo)
                newHi = Math.min(fullHi, newHi)

                return newSpan >= fullSpan - 1 ? null : [newLo, newHi]
            })
        }

        el.addEventListener('wheel', handleWheel, { passive: false })
        return () => el.removeEventListener('wheel', handleWheel)
    }, [fullDomain])

    const resetZoom = useCallback(() => setZoomDomain(null), [])

    return { containerRef, zoomDomain, isZoomed: zoomDomain != null, resetZoom }
}
