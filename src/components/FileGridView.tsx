import React, { useEffect, useRef, useState } from "react";
import {
    Checkbox,
    Dropdown,
    DropdownItem,
    DropdownList,
    Divider,
    MenuToggle,
    MenuToggleElement,
} from "@patternfly/react-core";
import { EllipsisVIcon, LinkIcon } from "@patternfly/react-icons";
import { FileEntry } from "../lib/cockpit";
import { formatBytes, IMAGE_THUMB_LIMIT } from "../lib/fileTypes";
import { thumbnailManager } from "../lib/thumbnails";
import { Strings } from "../i18n";
import { FileTypeIcon } from "./FileIcon";
import { buildEntryActionItems, EntryActions } from "./FileListView";

interface CardProps {
    entry: FileEntry;
    isSelected: boolean;
    isActive: boolean;
    thumbnailsEnabled: boolean;
    onToggleSelect: (path: string, checked: boolean) => void;
    actions: EntryActions;
    t: Strings;
}

const GridCard: React.FC<CardProps> = ({
    entry,
    isSelected,
    isActive,
    thumbnailsEnabled,
    onToggleSelect,
    actions,
    t,
}) => {
    const cardRef = useRef<HTMLDivElement | null>(null);
    const [thumbUrl, setThumbUrl] = useState<string | null>(null);
    const [menuOpen, setMenuOpen] = useState(false);

    const canLoadThumb =
        thumbnailsEnabled &&
        entry.category === "image" &&
        !entry.brokenSymlink &&
        entry.size > 0 &&
        entry.size <= IMAGE_THUMB_LIMIT;

    useEffect(() => {
        if (!canLoadThumb) {
            setThumbUrl(null);
            return;
        }
        const key = `${entry.path}:${entry.size}:${entry.mtime}`;
        const cached = thumbnailManager.getCached(key);
        if (cached) {
            setThumbUrl(cached);
            return;
        }

        const node = cardRef.current;
        if (!node) return;

        let cancelled = false;
        const observer = new IntersectionObserver(
            (entries) => {
                if (entries.some((e) => e.isIntersecting)) {
                    observer.disconnect();
                    thumbnailManager
                        .load(entry.path, entry.name, entry.size, entry.mtime)
                        .then((url) => {
                            if (!cancelled && url) setThumbUrl(url);
                        });
                }
            },
            { rootMargin: "160px" }
        );
        observer.observe(node);

        return () => {
            cancelled = true;
            observer.disconnect();
        };
    }, [canLoadThumb, entry.path, entry.name, entry.size, entry.mtime]);

    const actionItems = buildEntryActionItems(entry, actions, t);

    return (
        <div
            ref={cardRef}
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
                <Dropdown
                    isOpen={menuOpen}
                    onSelect={() => setMenuOpen(false)}
                    onOpenChange={(open) => setMenuOpen(open)}
                    popperProps={{ position: "right" }}
                    toggle={(toggleRef: React.Ref<MenuToggleElement>) => (
                        <MenuToggle
                            ref={toggleRef}
                            aria-label={t.actions}
                            variant="plain"
                            onClick={() => setMenuOpen((o) => !o)}
                            isExpanded={menuOpen}
                            className="cfv-grid-menu-btn"
                        >
                            <EllipsisVIcon />
                        </MenuToggle>
                    )}
                >
                    <DropdownList>
                        {actionItems.map((item, idx) =>
                            item.isSeparator ? (
                                <Divider component="li" key={`sep-${idx}`} />
                            ) : (
                                <DropdownItem
                                    key={`act-${idx}`}
                                    onClick={(ev) => {
                                        item.onClick?.(ev as unknown as React.MouseEvent, 0, {}, {});
                                    }}
                                >
                                    {item.title}
                                </DropdownItem>
                            )
                        )}
                    </DropdownList>
                </Dropdown>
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
};

interface GridProps {
    entries: FileEntry[];
    selectedPaths: Set<string>;
    activeEntryPath: string | null;
    thumbnailsEnabled: boolean;
    onToggleSelect: (path: string, checked: boolean) => void;
    actions: EntryActions;
    t: Strings;
}

export const FileGridView: React.FC<GridProps> = ({
    entries,
    selectedPaths,
    activeEntryPath,
    thumbnailsEnabled,
    onToggleSelect,
    actions,
    t,
}) => {
    return (
        <div className="cfv-grid">
            {entries.map((entry) => (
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
    );
};
