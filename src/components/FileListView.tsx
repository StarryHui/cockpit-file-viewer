import React from "react";
import {
    Table,
    TableGridBreakpoint,
    Thead,
    Tbody,
    Tr,
    Th,
    Td,
    ActionsColumn,
    IAction,
    ThProps,
} from "@patternfly/react-table";
import { Checkbox } from "@patternfly/react-core";
import { FastTooltip } from "./FastTooltip";
import { LinkIcon } from "@patternfly/react-icons";
import { FileEntry } from "../lib/cockpit";
import {
    formatBytes,
    formatDate,
    formatModeString,
    isExtractableArchive,
    isTextEditable,
} from "../lib/fileTypes";
import { Strings } from "../i18n";
import { FileTypeIcon } from "./FileIcon";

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

interface Props {
    entries: FileEntry[];
    selectedPaths: Set<string>;
    activeEntryPath: string | null;
    sortBy: SortColumn;
    sortDir: SortDirection;
    onSortChange: (col: SortColumn, dir: SortDirection) => void;
    onToggleSelect: (path: string, checked: boolean) => void;
    onToggleSelectAll: (checked: boolean) => void;
    actions: EntryActions;
    t: Strings;
}

export function buildEntryActionItems(entry: FileEntry, actions: EntryActions, t: Strings): IAction[] {
    const items: IAction[] = [];

    if (entry.isDir) {
        items.push(
            { title: t.openDir, onClick: () => actions.onOpen(entry) },
            { title: t.downloadTarGz, onClick: () => actions.onDownloadArchive(entry, "tar.gz") },
            { title: t.downloadZip, onClick: () => actions.onDownloadArchive(entry, "zip") }
        );
    } else {
        items.push({ title: t.preview, onClick: () => actions.onOpenFullscreen(entry, false) });
        if (isTextEditable(entry.category)) {
            items.push({ title: t.edit, onClick: () => actions.onOpenFullscreen(entry, true) });
        }
        items.push({ title: t.download, onClick: () => actions.onDownload(entry) });
    }

    items.push({ isSeparator: true });
    items.push(
        { title: t.rename, onClick: () => actions.onRename(entry) },
        { title: t.copy, onClick: () => actions.onCopy([entry]) },
        { title: t.move, onClick: () => actions.onMove([entry]) },
        { title: t.chmodChown, onClick: () => actions.onChmod([entry]) },
        { title: t.compress, onClick: () => actions.onCompress([entry]) }
    );

    if (!entry.isDir && isExtractableArchive(entry.name)) {
        items.push(
            { title: t.extract, onClick: () => actions.onExtract(entry, false) },
            { title: t.extractTo, onClick: () => actions.onExtract(entry, true) }
        );
    }

    items.push(
        { title: t.copyPath, onClick: () => actions.onCopyPath(entry) },
        { isSeparator: true },
        { title: t.delete, onClick: () => actions.onDelete([entry]) }
    );

    return items;
}

export const FileListView: React.FC<Props> = ({
    entries,
    selectedPaths,
    activeEntryPath,
    sortBy,
    sortDir,
    onSortChange,
    onToggleSelect,
    onToggleSelectAll,
    actions,
    t,
}) => {
    const allSelected = entries.length > 0 && entries.every((e) => selectedPaths.has(e.path));
    const someSelected = entries.some((e) => selectedPaths.has(e.path));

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
                {entries.map((entry) => {
                    const isChecked = selectedPaths.has(entry.path);
                    const isActive = activeEntryPath === entry.path;
                    return (
                        <Tr
                            key={entry.path}
                            isClickable
                            isRowSelected={isActive}
                            className={isActive ? "cfv-row-active" : undefined}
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
                                <ActionsColumn items={buildEntryActionItems(entry, actions, t)} />
                            </Td>
                        </Tr>
                    );
                })}
            </Tbody>
        </Table>
    );
};
