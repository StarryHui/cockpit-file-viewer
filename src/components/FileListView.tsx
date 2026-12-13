import React, { RefObject, useMemo } from "react";
import {
    Table,
    TableGridBreakpoint,
    Thead,
    Tbody,
    Tr,
    Th,
    Td,
    ThProps,
} from "@patternfly/react-table";
import { Checkbox } from "@patternfly/react-core";
import { LinkIcon } from "@patternfly/react-icons";
import { FileEntry } from "../lib/cockpit";
import { formatBytes, formatDate, formatModeString } from "../lib/fileTypes";
import { computeVirtualRange, useScrollMetrics } from "../lib/useVirtualWindow";
import { Strings } from "../i18n";
import { FileTypeIcon } from "./FileIcon";
import { FastTooltip } from "./FastTooltip";
import { EntryActionMenu } from "./EntryActionMenu";

export type SortColumn = "name" | "size" | "mtime";
export type SortDirection = "asc" | "desc";

export interface EntryActions {
    onOpen: (entry: FileEntry) => void;
    onSelectPreview: (entry: FileEntry) => void;
    onOpenFullscreen: (entry: FileEntry, editMode?: boolean) => void;
    onDownload: (entry: FileEntry) => void;
    onDownloadArchive: (entry: FileEntry, format: "tar.gz" | "zip") => void;
    onRename: (entry: FileEntry) => void;
    onCopy: (entries: FileEntry[]) => void;
    onMove: (entries: FileEntry[]) => void;
    onChmod: (entries: FileEntry[]) => void;
    onCompress: (entries: FileEntry[]) => void;
    onExtract: (entry: FileEntry, askTarget: boolean) => void;
    onDelete: (entries: FileEntry[]) => void;
    onCopyPath: (entry: FileEntry) => void;
}

const LIST_ROW_HEIGHT = 40;
const LIST_OVERSCAN = 12;

interface RowProps {
    entry: FileEntry;
    isChecked: boolean;
    isActive: boolean;
    onToggleSelect: (path: string, checked: boolean) => void;
    actions: EntryActions;
    t: Strings;
}

const FileRow: React.FC<RowProps> = React.memo(
    ({ entry, isChecked, isActive, onToggleSelect, actions, t }) => {
        return (
            <Tr
                isClickable
                isRowSelected={isActive}
                className={isActive ? "cfv-row cfv-row-active" : "cfv-row"}
                onRowClick={(ev) => {
                    const target = ev?.target as HTMLElement | undefined;
                    if (target?.closest("input, button, a, .pf-v6-c-menu, .pf-v6-c-menu-toggle")) {
                        return;
                    }
                    if (entry.isDir) {
                        actions.onOpen(entry);
                    } else {
                        actions.onSelectPreview(entry);
                    }
                }}
                onDoubleClick={(ev) => {
                    const target = ev.target as HTMLElement;
                    if (target.closest("input, button, a, .pf-v6-c-menu, .pf-v6-c-menu-toggle")) {
                        return;
                    }
                    if (entry.isDir) {
                        actions.onOpen(entry);
                    } else {
                        actions.onOpenFullscreen(entry, false);
                    }
                }}
            >
                <Td className="cfv-col-check">
                    <Checkbox
                        id={`chk-${entry.path}`}
                        aria-label={`Select ${entry.name}`}
                        isChecked={isChecked}
                        onChange={(_ev, checked) => onToggleSelect(entry.path, checked)}
                    />
                </Td>
                <Td dataLabel={t.name} className="cfv-cell-name">
                    <span className="cfv-name-wrap">
                        <FileTypeIcon category={entry.category} size="sm" />
                        <span className={`cfv-filename ${entry.brokenSymlink ? "cfv-broken-link" : ""}`}>
                            {entry.name}
                        </span>
                        {entry.isSymlink && (
                            <FastTooltip content={`${t.symlinkTo}: ${entry.linkTarget || ""}`}>
                                <span className="cfv-symlink-badge">
                                    <LinkIcon />
                                </span>
                            </FastTooltip>
                        )}
                    </span>
                </Td>
                <Td dataLabel={t.size} modifier="nowrap" className="cfv-cell-muted">
                    {entry.isDir ? "—" : formatBytes(entry.size)}
                </Td>
                <Td dataLabel={t.permissions} modifier="nowrap" className="cfv-cell-mono">
                    {formatModeString(entry.mode, entry.isDir, entry.isSymlink)}
                </Td>
                <Td dataLabel={t.owner} modifier="nowrap" className="cfv-cell-muted">
                    {entry.owner}:{entry.group}
                </Td>
                <Td dataLabel={t.modified} modifier="nowrap" className="cfv-cell-muted">
                    {formatDate(entry.mtime)}
                </Td>
                <Td isActionCell>
                    <EntryActionMenu entry={entry} actions={actions} t={t} />
                </Td>
            </Tr>
        );
    }
);
FileRow.displayName = "FileRow";

interface Props {
    entries: FileEntry[];
    selectedPaths: Set<string>;
    activeEntryPath: string | null;
    scrollContainerRef: RefObject<HTMLElement | null>;
    sortBy: SortColumn;
    sortDir: SortDirection;
    onSortChange: (col: SortColumn, dir: SortDirection) => void;
    onToggleSelect: (path: string, checked: boolean) => void;
    onToggleSelectAll: (checked: boolean) => void;
    actions: EntryActions;
    t: Strings;
}

export const FileListView: React.FC<Props> = ({
    entries,
    selectedPaths,
    activeEntryPath,
    scrollContainerRef,
    sortBy,
    sortDir,
    onSortChange,
    onToggleSelect,
    onToggleSelectAll,
    actions,
    t,
}) => {
    const { scrollTop, viewportHeight } = useScrollMetrics(scrollContainerRef);

    const { startIndex, endIndex, topSpacer, bottomSpacer } = useMemo(
        () => computeVirtualRange(entries.length, LIST_ROW_HEIGHT, scrollTop, viewportHeight, LIST_OVERSCAN),
        [entries.length, scrollTop, viewportHeight]
    );

    const visibleSlice = useMemo(
        () => entries.slice(startIndex, endIndex),
        [entries, startIndex, endIndex]
    );

    const allSelected = entries.length > 0 && selectedPaths.size >= entries.length && entries.every((e) => selectedPaths.has(e.path));
    const someSelected = selectedPaths.size > 0 && entries.some((e) => selectedPaths.has(e.path));

    const getSortParams = (col: SortColumn, colIndex: number): ThProps["sort"] => ({
        sortBy: {
            index: sortBy === "name" ? 1 : sortBy === "size" ? 2 : 5,
            direction: sortDir,
        },
        onSort: (_event, _index, direction) => {
            onSortChange(col, direction);
        },
        columnIndex: colIndex,
    });

    return (
        <Table
            aria-label={t.appTitle}
            variant="compact"
            isStickyHeader
            gridBreakPoint={TableGridBreakpoint.none}
            className="cfv-table"
        >
            <Thead>
                <Tr>
                    <Th screenReaderText="Select" className="cfv-col-check">
                        <Checkbox
                            id="cfv-select-all"
                            aria-label="Select all"
                            isChecked={allSelected ? true : someSelected ? null : false}
                            onChange={(_ev, checked) => onToggleSelectAll(checked)}
                        />
                    </Th>
                    <Th sort={getSortParams("name", 1)}>{t.name}</Th>
                    <Th sort={getSortParams("size", 2)} modifier="nowrap">{t.size}</Th>
                    <Th modifier="nowrap">{t.permissions}</Th>
                    <Th modifier="nowrap">{t.owner}</Th>
                    <Th sort={getSortParams("mtime", 5)} modifier="nowrap">{t.modified}</Th>
                    <Th screenReaderText={t.actions} />
                </Tr>
            </Thead>
            <Tbody>
                {topSpacer > 0 && (
                    <tr className="cfv-virtual-spacer" aria-hidden="true">
                        <td colSpan={7} style={{ height: `${topSpacer}px`, padding: 0, border: 0 }} />
                    </tr>
                )}
                {visibleSlice.map((entry) => (
                    <FileRow
                        key={entry.path}
                        entry={entry}
                        isChecked={selectedPaths.has(entry.path)}
                        isActive={activeEntryPath === entry.path}
                        onToggleSelect={onToggleSelect}
                        actions={actions}
                        t={t}
                    />
                ))}
                {bottomSpacer > 0 && (
                    <tr className="cfv-virtual-spacer" aria-hidden="true">
                        <td colSpan={7} style={{ height: `${bottomSpacer}px`, padding: 0, border: 0 }} />
                    </tr>
                )}
            </Tbody>
        </Table>
    );
};
