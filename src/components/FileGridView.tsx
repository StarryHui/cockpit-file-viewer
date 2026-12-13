import React, { RefObject, useEffect, useMemo, useState } from "react";
import { Checkbox } from "@patternfly/react-core";
import { LinkIcon } from "@patternfly/react-icons";
import { FileEntry } from "../lib/cockpit";
import { formatBytes, IMAGE_THUMB_LIMIT } from "../lib/fileTypes";
import { thumbnailManager } from "../lib/thumbnails";
import { computeVirtualRange, useScrollMetrics } from "../lib/useVirtualWindow";
import { Strings } from "../i18n";
import { FileTypeIcon } from "./FileIcon";
import { EntryActionMenu } from "./EntryActionMenu";
import type { EntryActions } from "./FileListView";

const GRID_MIN_CARD_WIDTH = 156;
const GRID_GAP = 12;
const GRID_PADDING = 14;
const GRID_ROW_HEIGHT = 204; // card height (~192px) + 12px gap
const GRID_OVERSCAN_ROWS = 2;

interface CardProps {
    entry: FileEntry;
    isSelected: boolean;
    isActive: boolean;
    thumbnailsEnabled: boolean;
    onToggleSelect: (path: string, checked: boolean) => void;
    actions: EntryActions;
    t: Strings;
}

const GridCard: React.FC<CardProps> = React.memo(
    ({ entry, isSelected, isActive, thumbnailsEnabled, onToggleSelect, actions, t }) => {
        const canLoadThumb =
            thumbnailsEnabled &&
            entry.category === "image" &&
            !entry.brokenSymlink &&
            entry.size > 0 &&
            entry.size <= IMAGE_THUMB_LIMIT;

        const cacheKey = `${entry.path}:${entry.size}:${entry.mtime}`;
        const [thumbUrl, setThumbUrl] = useState<string | null>(() =>
            canLoadThumb ? thumbnailManager.getCached(cacheKey) || null : null
        );

        useEffect(() => {
            if (!canLoadThumb) {
                setThumbUrl(null);
                return;
            }
            const cached = thumbnailManager.getCached(cacheKey);
            if (cached) {
                setThumbUrl(cached);
                return;
            }

            // Virtualization guarantees only visible/near-visible cards are mounted.
            // Abort immediately if the card scrolls out of the virtual window.
            const controller = new AbortController();
            thumbnailManager
                .load(entry.path, entry.name, entry.size, entry.mtime, controller.signal)
                .then((url) => {
                    if (!controller.signal.aborted && url) {
                        setThumbUrl(url);
                    }
                });

            return () => {
                controller.abort();
            };
        }, [canLoadThumb, cacheKey, entry.path, entry.name, entry.size, entry.mtime]);

        return (
            <div
                className={`cfv-grid-card ${isActive ? "cfv-grid-card--active" : ""} ${isSelected ? "cfv-grid-card--selected" : ""}`}
                onClick={(ev) => {
                    const target = ev.target as HTMLElement;
                    if (target.closest("input, button, .pf-v6-c-menu, .pf-v6-c-menu-toggle")) return;
                    if (entry.isDir) {
                        actions.onOpen(entry);
                    } else {
                        actions.onSelectPreview(entry);
                    }
                }}
                onDoubleClick={(ev) => {
                    const target = ev.target as HTMLElement;
                    if (target.closest("input, button, .pf-v6-c-menu, .pf-v6-c-menu-toggle")) return;
                    if (entry.isDir) {
                        actions.onOpen(entry);
                    } else {
                        actions.onOpenFullscreen(entry, false);
                    }
                }}
            >
                <div className="cfv-grid-card-top">
                    <Checkbox
                        id={`grid-chk-${entry.path}`}
                        aria-label={`Select ${entry.name}`}
                        isChecked={isSelected}
                        onChange={(_ev, checked) => onToggleSelect(entry.path, checked)}
                    />
                    <EntryActionMenu
                        entry={entry}
                        actions={actions}
                        t={t}
                        buttonClassName="cfv-grid-menu-btn"
                    />
                </div>

                <div className="cfv-grid-thumb">
                    {thumbUrl ? (
                        <img src={thumbUrl} alt={entry.name} loading="lazy" draggable={false} />
                    ) : (
                        <FileTypeIcon category={entry.category} size="lg" />
                    )}
                </div>

                <div className="cfv-grid-meta" title={entry.name}>
                    <div className={`cfv-grid-name ${entry.brokenSymlink ? "cfv-broken-link" : ""}`}>
                        {entry.isSymlink && <LinkIcon className="cfv-grid-link-icon" />}
                        <span>{entry.name}</span>
                    </div>
                    <div className="cfv-grid-sub">
                        {entry.isDir ? t.directory : formatBytes(entry.size)}
                    </div>
                </div>
            </div>
        );
    }
);
GridCard.displayName = "GridCard";

interface GridProps {
    entries: FileEntry[];
    selectedPaths: Set<string>;
    activeEntryPath: string | null;
    scrollContainerRef: RefObject<HTMLElement | null>;
    thumbnailsEnabled: boolean;
    onToggleSelect: (path: string, checked: boolean) => void;
    actions: EntryActions;
    t: Strings;
}

export const FileGridView: React.FC<GridProps> = ({
    entries,
    selectedPaths,
    activeEntryPath,
    scrollContainerRef,
    thumbnailsEnabled,
    onToggleSelect,
    actions,
    t,
}) => {
    const { scrollTop, viewportHeight, viewportWidth } = useScrollMetrics(scrollContainerRef);

    const columns = useMemo(() => {
        const innerWidth = Math.max(GRID_MIN_CARD_WIDTH, viewportWidth - GRID_PADDING * 2);
        return Math.max(1, Math.floor((innerWidth + GRID_GAP) / (GRID_MIN_CARD_WIDTH + GRID_GAP)));
    }, [viewportWidth]);

    const totalRows = Math.ceil(entries.length / columns);

    const { startIndex: startRow, endIndex: endRow, topSpacer, bottomSpacer } = useMemo(
        () =>
            computeVirtualRange(
                totalRows,
                GRID_ROW_HEIGHT,
                Math.max(0, scrollTop - GRID_PADDING),
                viewportHeight,
                GRID_OVERSCAN_ROWS
            ),
        [totalRows, scrollTop, viewportHeight]
    );

    const visibleSlice = useMemo(
        () => entries.slice(startRow * columns, endRow * columns),
        [entries, startRow, endRow, columns]
    );

    return (
        <div
            className="cfv-grid-virtual-wrap"
            style={{
                paddingTop: `${GRID_PADDING + topSpacer}px`,
                paddingBottom: `${GRID_PADDING + bottomSpacer}px`,
            }}
        >
            <div
                className="cfv-grid"
                style={{
                    gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
                }}
            >
                {visibleSlice.map((entry) => (
                    <GridCard
                        key={entry.path}
                        entry={entry}
                        isSelected={selectedPaths.has(entry.path)}
                        isActive={activeEntryPath === entry.path}
                        thumbnailsEnabled={thumbnailsEnabled}
                        onToggleSelect={onToggleSelect}
                        actions={actions}
                        t={t}
                    />
                ))}
            </div>
        </div>
    );
};
