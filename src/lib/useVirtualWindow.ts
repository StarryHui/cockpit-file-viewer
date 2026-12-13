import { RefObject, useEffect, useState } from "react";

export interface VirtualMetrics {
    scrollTop: number;
    viewportHeight: number;
    viewportWidth: number;
}

/**
 * Tracks a scroll container's scrollTop and dimensions using rAF throttling + ResizeObserver.
 * Keeps virtualized list and grid rendering at 60fps even for directories with 10,000+ entries.
 */
export function useScrollMetrics(containerRef: RefObject<HTMLElement | null>): VirtualMetrics {
    const [metrics, setMetrics] = useState<VirtualMetrics>({
        scrollTop: 0,
        viewportHeight: 800,
        viewportWidth: 1000,
    });

    useEffect(() => {
        const el = containerRef.current;
        if (!el) return;

        let rafId = 0;

        const measure = () => {
            rafId = 0;
            const nextTop = el.scrollTop;
            const nextH = el.clientHeight || 800;
            const nextW = el.clientWidth || 1000;
            setMetrics((prev) =>
                prev.scrollTop === nextTop &&
                prev.viewportHeight === nextH &&
                prev.viewportWidth === nextW
                    ? prev
                    : { scrollTop: nextTop, viewportHeight: nextH, viewportWidth: nextW }
            );
        };

        const scheduleMeasure = () => {
            if (!rafId) {
                rafId = requestAnimationFrame(measure);
            }
        };

        measure();
        el.addEventListener("scroll", scheduleMeasure, { passive: true });

        const ro = new ResizeObserver(scheduleMeasure);
        ro.observe(el);

        return () => {
            if (rafId) cancelAnimationFrame(rafId);
            el.removeEventListener("scroll", scheduleMeasure);
            ro.disconnect();
        };
    }, [containerRef]);

    return metrics;
}

export function computeVirtualRange(
    totalCount: number,
    rowHeight: number,
    scrollTop: number,
    viewportHeight: number,
    overscan: number
) {
    if (totalCount === 0) {
        return { startIndex: 0, endIndex: 0, topSpacer: 0, bottomSpacer: 0 };
    }
    const rawStart = Math.floor(scrollTop / rowHeight) - overscan;
    const rawEnd = Math.ceil((scrollTop + viewportHeight) / rowHeight) + overscan;
    const startIndex = Math.max(0, Math.min(totalCount, rawStart));
    const endIndex = Math.max(startIndex, Math.min(totalCount, rawEnd));
    const topSpacer = startIndex * rowHeight;
    const bottomSpacer = Math.max(0, (totalCount - endIndex) * rowHeight);
    return { startIndex, endIndex, topSpacer, bottomSpacer };
}
