import React, { useCallback, useEffect, useRef, useState } from "react";
import { AngleLeftIcon, AngleRightIcon } from "@patternfly/react-icons";

interface Props {
    targetRef: React.RefObject<HTMLDivElement | null>;
    /** Pass any value that changes when content width might change (e.g. entries count, viewMode, previewOpen) */
    depsKey?: string | number;
}

/**
 * Always-visible, proportional horizontal scrollbar pinned below the file list.
 * Automatically hides when content fits within the visible pane width.
 */
export const HorizontalScrollBar: React.FC<Props> = ({ targetRef, depsKey }) => {
    const trackRef = useRef<HTMLDivElement | null>(null);
    const dragRef = useRef<{ startX: number; startScrollLeft: number; maxScroll: number; trackTravel: number } | null>(
        null
    );

    const [metrics, setMetrics] = useState({
        scrollLeft: 0,
        scrollWidth: 0,
        clientWidth: 0,
    });
    const [dragging, setDragging] = useState(false);

    const updateMetrics = useCallback(() => {
        const el = targetRef.current;
        if (!el) return;
        setMetrics((prev) => {
            if (
                prev.scrollLeft === el.scrollLeft &&
                prev.scrollWidth === el.scrollWidth &&
                prev.clientWidth === el.clientWidth
            ) {
                return prev;
            }
            return {
                scrollLeft: el.scrollLeft,
                scrollWidth: el.scrollWidth,
                clientWidth: el.clientWidth,
            };
        });
    }, [targetRef]);

    useEffect(() => {
        const el = targetRef.current;
        if (!el) return;

        updateMetrics();
        const raf = requestAnimationFrame(updateMetrics);

        const onScroll = () => updateMetrics();
        el.addEventListener("scroll", onScroll, { passive: true });

        const ro = new ResizeObserver(() => updateMetrics());
        ro.observe(el);
        if (el.firstElementChild) {
            ro.observe(el.firstElementChild);
        }

        const mo = new MutationObserver(() => {
            ro.disconnect();
            ro.observe(el);
            if (el.firstElementChild) {
                ro.observe(el.firstElementChild);
            }
            updateMetrics();
        });
        mo.observe(el, { childList: true });

        window.addEventListener("resize", updateMetrics);

        return () => {
            cancelAnimationFrame(raf);
            el.removeEventListener("scroll", onScroll);
            ro.disconnect();
            mo.disconnect();
            window.removeEventListener("resize", updateMetrics);
        };
    }, [targetRef, updateMetrics, depsKey]);

    const maxScroll = Math.max(0, metrics.scrollWidth - metrics.clientWidth);
    if (maxScroll <= 2) {
        return null;
    }

    const visibleRatio = Math.min(1, metrics.clientWidth / metrics.scrollWidth);
    const thumbPct = Math.max(12, visibleRatio * 100);
    const progress = maxScroll > 0 ? metrics.scrollLeft / maxScroll : 0;
    const leftPct = progress * (100 - thumbPct);

    const scrollByStep = (delta: number) => {
        const el = targetRef.current;
        if (!el) return;
        el.scrollTo({ left: Math.max(0, Math.min(maxScroll, el.scrollLeft + delta)), behavior: "smooth" });
    };

    const onTrackClick = (e: React.MouseEvent<HTMLDivElement>) => {
        if ((e.target as HTMLElement).closest(".cfv-hscroll-thumb")) return;
        const track = trackRef.current;
        const el = targetRef.current;
        if (!track || !el) return;
        const rect = track.getBoundingClientRect();
        const clickRatio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        el.scrollLeft = clickRatio * maxScroll;
    };

    const onThumbPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
        if (e.button !== 0) return;
        const track = trackRef.current;
        const el = targetRef.current;
        if (!track || !el) return;
        e.preventDefault();
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        const trackWidth = track.getBoundingClientRect().width;
        const thumbWidth = (thumbPct / 100) * trackWidth;
        const trackTravel = Math.max(1, trackWidth - thumbWidth);
        dragRef.current = {
            startX: e.clientX,
            startScrollLeft: el.scrollLeft,
            maxScroll,
            trackTravel,
        };
        setDragging(true);
    };

    const onThumbPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!dragRef.current || !targetRef.current) return;
        const dx = e.clientX - dragRef.current.startX;
        const deltaScroll = (dx / dragRef.current.trackTravel) * dragRef.current.maxScroll;
        targetRef.current.scrollLeft = Math.max(
            0,
            Math.min(dragRef.current.maxScroll, dragRef.current.startScrollLeft + deltaScroll)
        );
    };

    const onThumbPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!dragRef.current) return;
        dragRef.current = null;
        setDragging(false);
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
        }
    };

    return (
        <div className="cfv-hscroll-bar" role="scrollbar" aria-orientation="horizontal" aria-valuenow={Math.round(progress * 100)}>
            <button
                type="button"
                className="cfv-hscroll-btn"
                aria-label="Scroll left"
                disabled={metrics.scrollLeft <= 0}
                onClick={() => scrollByStep(-180)}
            >
                <AngleLeftIcon />
            </button>
            <div ref={trackRef} className="cfv-hscroll-track" onClick={onTrackClick}>
                <div
                    className={`cfv-hscroll-thumb ${dragging ? "cfv-hscroll-thumb--dragging" : ""}`}
                    style={{
                        width: `${thumbPct}%`,
                        left: `${leftPct}%`,
                    }}
                    onPointerDown={onThumbPointerDown}
                    onPointerMove={onThumbPointerMove}
                    onPointerUp={onThumbPointerUp}
                    onPointerCancel={onThumbPointerUp}
                />
            </div>
            <button
                type="button"
                className="cfv-hscroll-btn"
                aria-label="Scroll right"
                disabled={metrics.scrollLeft >= maxScroll - 1}
                onClick={() => scrollByStep(180)}
            >
                <AngleRightIcon />
            </button>
        </div>
    );
};
