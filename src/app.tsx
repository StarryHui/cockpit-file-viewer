import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    Alert,
    AlertActionCloseButton,
    AlertGroup,
    Breadcrumb,
    BreadcrumbItem,
    Button,
    Drawer,
    DrawerActions,
    DrawerCloseButton,
    DrawerContent,
    DrawerContentBody,
    DrawerHead,
    DrawerPanelContent,
    EmptyState,
    EmptyStateBody,
    Label,
    Modal,
    ModalBody,
    ModalHeader,
    Page,
    PageSection,
    Progress,
    ProgressMeasureLocation,
    SearchInput,
    Spinner,
    TextInput,
    Title,
    ToggleGroup,
    ToggleGroupItem,
    Toolbar,
    ToolbarContent,
    ToolbarGroup,
    ToolbarItem,
} from "@patternfly/react-core";
import {
    ArrowUpIcon,
    ColumnsIcon,
    CompressArrowsAltIcon,
    CopyIcon,
    DownloadIcon,
    EditIcon,
    ExpandArrowsAltIcon,
    EyeIcon,
    EyeSlashIcon,
    FileMedicalIcon,
    FolderIcon,
    FolderPlusIcon,
    HomeIcon,
    ImageIcon,
    KeyIcon,
    ListIcon,
    LockIcon,
    LockOpenIcon,
    ServerIcon,
    SyncAltIcon,
    ThIcon,
    TrashIcon,
    UploadIcon,
} from "@patternfly/react-icons";
import {
    changePermissions,
    compressEntries,
    copyEntries,
    createDirectory,
    createEmptyFile,
    deleteEntries,
    dirname,
    downloadAsArchive,
    downloadSingleFile,
    extractArchive,
    FileEntry,
    formatCockpitError,
    getUserInfo,
    joinPath,
    listDirectory,
    moveEntries,
    renameEntry,
    watchAdminPermission,
    writeBinaryFile,
} from "./lib/cockpit";
import { thumbnailManager } from "./lib/thumbnails";
import { getStrings } from "./i18n";
import { FastTooltip } from "./components/FastTooltip";
import { EntryActions, FileListView, SortColumn, SortDirection } from "./components/FileListView";
import { FileGridView } from "./components/FileGridView";
import { PreviewContent } from "./components/PreviewContent";
import { ActionModals, ModalState } from "./components/Modals";
import { FileTypeIcon } from "./components/FileIcon";
import { HorizontalScrollBar } from "./components/HorizontalScrollBar";

interface ToastItem {
    id: number;
    variant: "success" | "danger" | "info";
    message: string;
}

interface UploadProgressState {
    fileName: string;
    fileIndex: number;
    totalFiles: number;
    percent: number;
}

function readStoredBool(key: string, fallback: boolean): boolean {
    try {
        const v = localStorage.getItem(key);
        return v === null ? fallback : v === "true";
    } catch {
        return fallback;
    }
}

function readStoredView(): "list" | "grid" {
    try {
        return localStorage.getItem("cfv:viewMode") === "grid" ? "grid" : "list";
    } catch {
        return "list";
    }
}

export const App: React.FC = () => {
    const t = useMemo(() => getStrings(), []);

    const [homeDir, setHomeDir] = useState<string>("/");
    const [currentDir, setCurrentDir] = useState<string>("");
    const [entries, setEntries] = useState<FileEntry[]>([]);
    const [loading, setLoading] = useState<boolean>(true);
    const [dirError, setDirError] = useState<string | null>(null);
    const [isAdmin, setIsAdmin] = useState<boolean>(false);

    // Path editing
    const [editingPath, setEditingPath] = useState(false);
    const [pathInput, setPathInput] = useState("");

    // Toolbar filters & view state
    const [searchQuery, setSearchQuery] = useState("");
    const [showHidden, setShowHidden] = useState<boolean>(() => readStoredBool("cfv:showHidden", false));
    const [viewMode, setViewMode] = useState<"list" | "grid">(() => readStoredView());
    const [thumbnailsEnabled, setThumbnailsEnabled] = useState<boolean>(() =>
        readStoredBool("cfv:thumbnails", true)
    );
    const [sortBy, setSortBy] = useState<SortColumn>("name");
    const [sortDir, setSortDir] = useState<SortDirection>("asc");

    // Selection & preview state
    const [selectedPaths, setSelectedPaths] = useState<Set<string>>(new Set());
    const [previewEntry, setPreviewEntry] = useState<FileEntry | null>(null);
    const [previewOpen, setPreviewOpen] = useState<boolean>(false);
    const [fullscreenOpen, setFullscreenOpen] = useState<boolean>(false);
    const [fullscreenEdit, setFullscreenEdit] = useState<boolean>(false);
    const [editorDirty, setEditorDirty] = useState<boolean>(false);

    // Modals, drag/drop upload, toasts
    const [modal, setModal] = useState<ModalState>({ type: "none" });
    const [actionBusy, setActionBusy] = useState(false);
    const [dragging, setDragging] = useState(false);
    const [uploadProgress, setUploadProgress] = useState<UploadProgressState | null>(null);
    const [toasts, setToasts] = useState<ToastItem[]>([]);

    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const listScrollRef = useRef<HTMLDivElement | null>(null);
    const dragCounterRef = useRef(0);
    const internalDragRef = useRef(false);
    const toastSeqRef = useRef(1);

    // Track in-page drags so dragging images/text inside the app never triggers file upload overlay
    useEffect(() => {
        const onWinDragStart = () => {
            internalDragRef.current = true;
        };
        const onWinDragEnd = () => {
            internalDragRef.current = false;
            dragCounterRef.current = 0;
            setDragging(false);
        };
        window.addEventListener("dragstart", onWinDragStart, true);
        window.addEventListener("dragend", onWinDragEnd, true);
        return () => {
            window.removeEventListener("dragstart", onWinDragStart, true);
            window.removeEventListener("dragend", onWinDragEnd, true);
        };
    }, []);

    const notify = useCallback((variant: "success" | "danger" | "info", message: string) => {
        const id = toastSeqRef.current++;
        setToasts((prev) => [...prev.slice(-4), { id, variant, message }]);
        setTimeout(() => {
            setToasts((prev) => prev.filter((item) => item.id !== id));
        }, variant === "danger" ? 8000 : 4000);
    }, []);

    const loadDir = useCallback(
        async (targetPath: string, pushLocation = true) => {
            setLoading(true);
            setDirError(null);
            thumbnailManager.clearQueue();
            try {
                const listing = await listDirectory(targetPath);
                setCurrentDir(listing.path);
                setEntries(listing.entries);
                setSelectedPaths(new Set());
                setPathInput(listing.path);
                if (pushLocation && window.cockpit?.location) {
                    const existing = window.cockpit.location.options?.path;
                    if (existing !== listing.path) {
                        window.cockpit.location.go([], { path: listing.path });
                    }
                }
                // Keep active preview entry refreshed if still in this directory
                setPreviewEntry((prev) => {
                    if (!prev) return null;
                    const match = listing.entries.find((e) => e.path === prev.path);
                    return match || null;
                });
            } catch (err) {
                setDirError(formatCockpitError(err));
            } finally {
                setLoading(false);
            }
        },
        []
    );

    // Initial boot: resolve user home + Cockpit URL location
    useEffect(() => {
        let mounted = true;
        getUserInfo()
            .then((user) => {
                if (!mounted) return;
                const home = user.home || "/";
                setHomeDir(home);
                const locPath = window.cockpit?.location?.options?.path;
                loadDir(locPath || home, false);
            })
            .catch(() => {
                if (!mounted) return;
                const locPath = window.cockpit?.location?.options?.path;
                loadDir(locPath || "/", false);
            });

        const stopWatchPerm = watchAdminPermission((allowed) => {
            setIsAdmin((prev) => {
                if (prev !== allowed) {
                    setCurrentDir((cur) => {
                        if (cur) loadDir(cur, false);
                        return cur;
                    });
                }
                return allowed;
            });
        });

        const onLocationChanged = () => {
            const locPath = window.cockpit?.location?.options?.path;
            if (locPath) {
                loadDir(locPath, false);
            }
        };
        window.cockpit?.addEventListener("locationchanged", onLocationChanged);

        return () => {
            mounted = false;
            stopWatchPerm();
            window.cockpit?.removeEventListener("locationchanged", onLocationChanged);
            thumbnailManager.clearAll();
        };
    }, [loadDir]);

    const handleToggleHidden = () => {
        setShowHidden((v) => {
            const next = !v;
            try {
                localStorage.setItem("cfv:showHidden", String(next));
            } catch {
                // ignore
            }
            return next;
        });
    };

    const handleSetViewMode = (mode: "list" | "grid") => {
        setViewMode(mode);
        try {
            localStorage.setItem("cfv:viewMode", mode);
        } catch {
            // ignore
        }
    };

    const handleToggleThumbnails = () => {
        setThumbnailsEnabled((v) => {
            const next = !v;
            if (!next) thumbnailManager.clearQueue();
            try {
                localStorage.setItem("cfv:thumbnails", String(next));
            } catch {
                // ignore
            }
            return next;
        });
    };

    // Filtered and sorted directory entries
    const visibleEntries = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        const filtered = entries.filter((e) => {
            if (!showHidden && e.name.startsWith(".")) return false;
            if (q && !e.name.toLowerCase().includes(q)) return false;
            return true;
        });

        const mul = sortDir === "asc" ? 1 : -1;
        return [...filtered].sort((a, b) => {
            if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
            if (sortBy === "size") return (a.size - b.size) * mul;
            if (sortBy === "mtime") return (a.mtime - b.mtime) * mul;
            return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }) * mul;
        });
    }, [entries, showHidden, searchQuery, sortBy, sortDir]);

    const imageEntries = useMemo(
        () => visibleEntries.filter((e) => e.category === "image" && !e.brokenSymlink),
        [visibleEntries]
    );

    const selectedEntries = useMemo(
        () => visibleEntries.filter((e) => selectedPaths.has(e.path)),
        [visibleEntries, selectedPaths]
    );

    const confirmLeaveDirty = useCallback(() => {
        if (editorDirty) {
            return window.confirm(t.unsavedConfirm);
        }
        return true;
    }, [editorDirty, t.unsavedConfirm]);

    const navigateTo = useCallback(
        (targetPath: string) => {
            if (!confirmLeaveDirty()) return;
            setEditorDirty(false);
            setEditingPath(false);
            setSearchQuery("");
            loadDir(targetPath, true);
        },
        [confirmLeaveDirty, loadDir]
    );

    // Upload handler (supports multi-file + drag & drop)
    const handleUploadFiles = useCallback(
        async (fileList: FileList | File[]) => {
            const files = Array.from(fileList);
            if (files.length === 0 || !currentDir) return;
            let successCount = 0;
            try {
                for (let i = 0; i < files.length; i++) {
                    const file = files[i];
                    const targetPath = joinPath(currentDir, file.name);
                    setUploadProgress({
                        fileName: file.name,
                        fileIndex: i + 1,
                        totalFiles: files.length,
                        percent: 0,
                    });
                    await writeBinaryFile(targetPath, file, (loaded, total) => {
                        const pct = total > 0 ? Math.round((loaded / total) * 100) : 100;
                        setUploadProgress({
                            fileName: file.name,
                            fileIndex: i + 1,
                            totalFiles: files.length,
                            percent: pct,
                        });
                    });
                    successCount++;
                }
                notify("success", t.uploadSuccess(successCount));
                loadDir(currentDir, false);
            } catch (err) {
                notify("danger", `${t.uploadFailed}: ${formatCockpitError(err)}`);
                if (successCount > 0) loadDir(currentDir, false);
            } finally {
                setUploadProgress(null);
            }
        },
        [currentDir, loadDir, notify, t]
    );

    // File / directory action handlers
    const handleDownloadEntry = useCallback(
        async (entry: FileEntry) => {
            try {
                if (entry.isDir) {
                    await downloadAsArchive(currentDir, [entry.name], "tar.gz", `${entry.name}.tar.gz`);
                } else {
                    await downloadSingleFile(entry.path, entry.name);
                }
            } catch (err) {
                notify("danger", `${t.errorPrefix}${formatCockpitError(err)}`);
            }
        },
        [currentDir, notify, t.errorPrefix]
    );

    const handleDownloadArchiveEntries = useCallback(
        async (targetEntries: FileEntry[], format: "tar.gz" | "zip") => {
            if (targetEntries.length === 0) return;
            const names = targetEntries.map((e) => e.name);
            const base = targetEntries.length === 1 ? targetEntries[0].name : "files";
            try {
                await downloadAsArchive(currentDir, names, format, `${base}.${format}`);
            } catch (err) {
                notify("danger", `${t.errorPrefix}${formatCockpitError(err)}`);
            }
        },
        [currentDir, notify, t.errorPrefix]
    );

    const runAction = useCallback(
        async (fn: () => Promise<void>, successMsg?: string) => {
            setActionBusy(true);
            try {
                await fn();
                setModal({ type: "none" });
                if (successMsg) notify("success", successMsg);
                await loadDir(currentDir, false);
            } catch (err) {
                notify("danger", `${t.errorPrefix}${formatCockpitError(err)}`);
            } finally {
                setActionBusy(false);
            }
        },
        [currentDir, loadDir, notify, t.errorPrefix]
    );

    const entryActions: EntryActions = useMemo(
        () => ({
            onOpen: (entry) => {
                if (entry.isDir) {
                    navigateTo(entry.path);
                } else {
                    if (!confirmLeaveDirty()) return;
                    setEditorDirty(false);
                    setPreviewEntry(entry);
                    setPreviewOpen(true);
                }
            },
            onSelectPreview: (entry) => {
                if (previewEntry?.path !== entry.path && !confirmLeaveDirty()) return;
                setEditorDirty(false);
                setPreviewEntry(entry);
                setPreviewOpen(true);
            },
            onOpenFullscreen: (entry, editMode = false) => {
                if (previewEntry?.path !== entry.path && !confirmLeaveDirty()) return;
                setEditorDirty(false);
                setPreviewEntry(entry);
                setFullscreenEdit(editMode);
                setFullscreenOpen(true);
            },
            onDownload: handleDownloadEntry,
            onDownloadArchive: (entry, format) => handleDownloadArchiveEntries([entry], format),
            onRename: (entry) => setModal({ type: "rename", entry }),
            onCopy: (items) => setModal({ type: "copy", entries: items }),
            onMove: (items) => setModal({ type: "move", entries: items }),
            onChmod: (items) => setModal({ type: "chmod", entries: items }),
            onCompress: (items) => setModal({ type: "compress", entries: items }),
            onExtract: (entry, askTarget) => {
                if (askTarget) {
                    setModal({ type: "extract", entry });
                } else {
                    runAction(() => extractArchive(entry.path, currentDir), t.operationDone);
                }
            },
            onDelete: (items) => setModal({ type: "delete", entries: items }),
            onCopyPath: (entry) => {
                navigator.clipboard
                    ?.writeText(entry.path)
                    .then(() => notify("info", `${t.pathCopied}: ${entry.path}`))
                    .catch(() => notify("info", entry.path));
            },
        }),
        [
            confirmLeaveDirty,
            currentDir,
            handleDownloadArchiveEntries,
            handleDownloadEntry,
            navigateTo,
            notify,
            previewEntry?.path,
            runAction,
            t.operationDone,
            t.pathCopied,
        ]
    );

    // Breadcrumb segments
    const breadcrumbParts = useMemo(() => {
        if (!currentDir || currentDir === "/") return [];
        const parts = currentDir.split("/").filter(Boolean);
        return parts.map((name, idx) => ({
            name,
            path: "/" + parts.slice(0, idx + 1).join("/"),
        }));
    }, [currentDir]);

    // External file drag & drop handlers (ignores any internal in-page drag)
    const isExternalFileDrag = (e: React.DragEvent): boolean => {
        if (internalDragRef.current) return false;
        const types = Array.from(e.dataTransfer.types || []);
        if (!types.includes("Files")) return false;
        // Browser dragging an in-page <img> or link includes text/uri-list or text/html
        if (types.includes("text/uri-list") || types.includes("text/html")) return false;
        return true;
    };

    const onDragEnter = (e: React.DragEvent) => {
        if (!isExternalFileDrag(e)) return;
        e.preventDefault();
        dragCounterRef.current++;
        setDragging(true);
    };

    const onDragOver = (e: React.DragEvent) => {
        if (!isExternalFileDrag(e)) return;
        e.preventDefault();
    };

    const onDragLeave = (e: React.DragEvent) => {
        if (!isExternalFileDrag(e)) return;
        e.preventDefault();
        dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
        if (dragCounterRef.current === 0) setDragging(false);
    };

    const onDrop = (e: React.DragEvent) => {
        dragCounterRef.current = 0;
        setDragging(false);
        if (!isExternalFileDrag(e)) return;
        e.preventDefault();
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            handleUploadFiles(e.dataTransfer.files);
        }
    };

    const previewDrawerPanel = (
        <DrawerPanelContent
            isResizable
            defaultSize="44%"
            minSize="320px"
            maxSize="75%"
            className="cfv-preview-drawer"
        >
            <DrawerHead className="cfv-drawer-head">
                <div className="cfv-drawer-title-wrap">
                    {previewEntry && <FileTypeIcon category={previewEntry.category} size="sm" />}
                    <Title headingLevel="h3" size="md" className="cfv-drawer-title" title={previewEntry?.path}>
                        {previewEntry ? previewEntry.name : t.preview}
                    </Title>
                </div>
                <DrawerActions>
                    {previewEntry && !previewEntry.isDir && (
                        <>
                            <FastTooltip content={t.download}>
                                <Button
                                    variant="plain"
                                    aria-label={t.download}
                                    onClick={() => handleDownloadEntry(previewEntry)}
                                >
                                    <DownloadIcon />
                                </Button>
                            </FastTooltip>
                            <FastTooltip content={t.fullscreen}>
                                <Button
                                    variant="plain"
                                    aria-label={t.fullscreen}
                                    onClick={() => {
                                        setFullscreenEdit(false);
                                        setFullscreenOpen(true);
                                    }}
                                >
                                    <ExpandArrowsAltIcon />
                                </Button>
                            </FastTooltip>
                        </>
                    )}
                    <DrawerCloseButton
                        onClick={() => {
                            if (!confirmLeaveDirty()) return;
                            setEditorDirty(false);
                            setPreviewOpen(false);
                        }}
                    />
                </DrawerActions>
            </DrawerHead>
            <div className="cfv-drawer-body">
                {!fullscreenOpen && (
                    <PreviewContent
                        entry={previewEntry}
                        imageEntries={imageEntries}
                        onSelectEntry={(next) => {
                            if (!confirmLeaveDirty()) return;
                            setEditorDirty(false);
                            setPreviewEntry(next);
                        }}
                        onOpenDir={(dir) => navigateTo(dir.path)}
                        onDownload={handleDownloadEntry}
                        onDownloadArchive={(e, fmt) => handleDownloadArchiveEntries([e], fmt)}
                        onExtract={(e, ask) => entryActions.onExtract(e, ask)}
                        onSaved={() => loadDir(currentDir, false)}
                        onDirtyChange={setEditorDirty}
                        onNotify={notify}
                        t={t}
                    />
                )}
            </div>
        </DrawerPanelContent>
    );

    return (
        <div
            className="cfv-root"
            onDragEnter={onDragEnter}
            onDragOver={onDragOver}
            onDragLeave={onDragLeave}
            onDrop={onDrop}
        >
            <input
                ref={fileInputRef}
                type="file"
                multiple
                style={{ display: "none" }}
                onChange={(e) => {
                    if (e.target.files && e.target.files.length > 0) {
                        handleUploadFiles(e.target.files);
                        e.target.value = "";
                    }
                }}
            />

            <Page className="cfv-page">
                {/* Header: Navigation + Breadcrumb + Admin Status */}
                <PageSection hasBodyWrapper={false} className="cfv-header-section" padding={{ default: "padding" }}>
                    <div className="cfv-header-row">
                        <div className="cfv-nav-controls">
                            <FastTooltip content={t.up}>
                                <Button
                                    variant="control"
                                    aria-label={t.up}
                                    isDisabled={!currentDir || currentDir === "/"}
                                    onClick={() => navigateTo(dirname(currentDir))}
                                >
                                    <ArrowUpIcon />
                                </Button>
                            </FastTooltip>
                            <FastTooltip content={t.home}>
                                <Button
                                    variant="control"
                                    aria-label={t.home}
                                    onClick={() => navigateTo(homeDir)}
                                >
                                    <HomeIcon />
                                </Button>
                            </FastTooltip>
                            <FastTooltip content={t.rootDir}>
                                <Button
                                    variant="control"
                                    aria-label={t.rootDir}
                                    onClick={() => navigateTo("/")}
                                >
                                    <ServerIcon />
                                </Button>
                            </FastTooltip>
                            <FastTooltip content={t.refresh}>
                                <Button
                                    variant="control"
                                    aria-label={t.refresh}
                                    onClick={() => loadDir(currentDir || homeDir, false)}
                                >
                                    <SyncAltIcon />
                                </Button>
                            </FastTooltip>
                        </div>

                        <div className="cfv-path-bar">
                            {editingPath ? (
                                <form
                                    className="cfv-path-form"
                                    onSubmit={(e) => {
                                        e.preventDefault();
                                        const target = pathInput.trim();
                                        if (target) navigateTo(target);
                                    }}
                                >
                                    <TextInput
                                        aria-label={t.pathPlaceholder}
                                        placeholder={t.pathPlaceholder}
                                        value={pathInput}
                                        onChange={(_ev, v) => setPathInput(v)}
                                        onKeyDown={(e) => {
                                            if (e.key === "Escape") {
                                                setPathInput(currentDir);
                                                setEditingPath(false);
                                            }
                                        }}
                                        autoFocus
                                    />
                                    <Button variant="primary" type="submit" size="sm">
                                        {t.go}
                                    </Button>
                                    <Button
                                        variant="plain"
                                        size="sm"
                                        onClick={() => {
                                            setPathInput(currentDir);
                                            setEditingPath(false);
                                        }}
                                    >
                                        {t.cancel}
                                    </Button>
                                </form>
                            ) : (
                                <div className="cfv-breadcrumb-wrap">
                                    <Breadcrumb>
                                        <BreadcrumbItem
                                            component="button"
                                            isActive={currentDir === "/"}
                                            onClick={() => navigateTo("/")}
                                        >
                                            /
                                        </BreadcrumbItem>
                                        {breadcrumbParts.map((part, i) => (
                                            <BreadcrumbItem
                                                key={part.path}
                                                component="button"
                                                isActive={i === breadcrumbParts.length - 1}
                                                onClick={() => navigateTo(part.path)}
                                            >
                                                {part.name}
                                            </BreadcrumbItem>
                                        ))}
                                    </Breadcrumb>
                                    <FastTooltip content={t.pathPlaceholder}>
                                        <Button
                                            variant="plain"
                                            size="sm"
                                            aria-label="Edit path"
                                            onClick={() => {
                                                setPathInput(currentDir);
                                                setEditingPath(true);
                                            }}
                                        >
                                            <EditIcon />
                                        </Button>
                                    </FastTooltip>
                                </div>
                            )}
                        </div>

                        <div className="cfv-header-right">
                            <Label
                                isCompact
                                color={isAdmin ? "green" : "grey"}
                                icon={isAdmin ? <LockOpenIcon /> : <LockIcon />}
                            >
                                {isAdmin ? t.adminActive : t.adminInactive}
                            </Label>
                        </div>
                    </div>

                    {/* Toolbar */}
                    <Toolbar className="cfv-toolbar" isSticky>
                        <ToolbarContent>
                            <ToolbarItem className="cfv-search-item">
                                <SearchInput
                                    placeholder={t.searchPlaceholder}
                                    value={searchQuery}
                                    onChange={(_ev, val) => setSearchQuery(val)}
                                    onClear={() => setSearchQuery("")}
                                    resultsCount={searchQuery ? String(visibleEntries.length) : undefined}
                                />
                            </ToolbarItem>

                            <ToolbarGroup variant="action-group">
                                <ToolbarItem>
                                    <Button
                                        variant="primary"
                                        icon={<UploadIcon />}
                                        onClick={() => fileInputRef.current?.click()}
                                    >
                                        {t.upload}
                                    </Button>
                                </ToolbarItem>
                                <ToolbarItem>
                                    <Button
                                        variant="secondary"
                                        icon={<FileMedicalIcon />}
                                        onClick={() => setModal({ type: "createFile" })}
                                    >
                                        {t.newFile}
                                    </Button>
                                </ToolbarItem>
                                <ToolbarItem>
                                    <Button
                                        variant="secondary"
                                        icon={<FolderPlusIcon />}
                                        onClick={() => setModal({ type: "createFolder" })}
                                    >
                                        {t.newFolder}
                                    </Button>
                                </ToolbarItem>
                            </ToolbarGroup>

                            <ToolbarGroup align={{ default: "alignEnd" }} variant="action-group-plain">
                                <ToolbarItem>
                                    <span className="cfv-item-count">{t.itemsCount(visibleEntries.length)}</span>
                                </ToolbarItem>
                                <ToolbarItem>
                                    <FastTooltip content={showHidden ? t.hideHidden : t.showHidden}>
                                        <Button
                                            variant={showHidden ? "secondary" : "control"}
                                            aria-label={t.showHidden}
                                            onClick={handleToggleHidden}
                                        >
                                            {showHidden ? <EyeIcon /> : <EyeSlashIcon />}
                                        </Button>
                                    </FastTooltip>
                                </ToolbarItem>
                                {viewMode === "grid" && (
                                    <ToolbarItem>
                                        <FastTooltip content={thumbnailsEnabled ? t.thumbnailsOn : t.thumbnailsOff}>
                                            <Button
                                                variant={thumbnailsEnabled ? "secondary" : "control"}
                                                aria-label={t.thumbnailsOn}
                                                onClick={handleToggleThumbnails}
                                            >
                                                <ImageIcon />
                                            </Button>
                                        </FastTooltip>
                                    </ToolbarItem>
                                )}
                                <ToolbarItem>
                                    <ToggleGroup aria-label="View mode">
                                        <ToggleGroupItem
                                            icon={<ListIcon />}
                                            aria-label={t.listView}
                                            isSelected={viewMode === "list"}
                                            onChange={() => handleSetViewMode("list")}
                                        />
                                        <ToggleGroupItem
                                            icon={<ThIcon />}
                                            aria-label={t.gridView}
                                            isSelected={viewMode === "grid"}
                                            onChange={() => handleSetViewMode("grid")}
                                        />
                                    </ToggleGroup>
                                </ToolbarItem>
                                <ToolbarItem>
                                    <FastTooltip content={t.togglePreview}>
                                        <Button
                                            variant={previewOpen ? "secondary" : "control"}
                                            aria-label={t.togglePreview}
                                            onClick={() => {
                                                if (previewOpen && !confirmLeaveDirty()) return;
                                                setEditorDirty(false);
                                                setPreviewOpen((o) => !o);
                                            }}
                                        >
                                            <ColumnsIcon />
                                        </Button>
                                    </FastTooltip>
                                </ToolbarItem>
                            </ToolbarGroup>
                        </ToolbarContent>
                    </Toolbar>

                    {/* Batch Selection Bar */}
                    {selectedEntries.length > 0 && (
                        <div className="cfv-batch-bar">
                            <Label color="blue">{t.selectedCount(selectedEntries.length)}</Label>
                            <Button
                                variant="secondary"
                                size="sm"
                                icon={<DownloadIcon />}
                                onClick={() =>
                                    selectedEntries.length === 1 && !selectedEntries[0].isDir
                                        ? handleDownloadEntry(selectedEntries[0])
                                        : handleDownloadArchiveEntries(selectedEntries, "tar.gz")
                                }
                            >
                                {selectedEntries.length === 1 && !selectedEntries[0].isDir
                                    ? t.download
                                    : t.downloadTarGz}
                            </Button>
                            <Button
                                variant="secondary"
                                size="sm"
                                icon={<DownloadIcon />}
                                onClick={() => handleDownloadArchiveEntries(selectedEntries, "zip")}
                            >
                                {t.downloadZip}
                            </Button>
                            <Button
                                variant="secondary"
                                size="sm"
                                icon={<CopyIcon />}
                                onClick={() => setModal({ type: "copy", entries: selectedEntries })}
                            >
                                {t.copy}
                            </Button>
                            <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => setModal({ type: "move", entries: selectedEntries })}
                            >
                                {t.move}
                            </Button>
                            <Button
                                variant="secondary"
                                size="sm"
                                icon={<KeyIcon />}
                                onClick={() => setModal({ type: "chmod", entries: selectedEntries })}
                            >
                                {t.chmodChown}
                            </Button>
                            <Button
                                variant="secondary"
                                size="sm"
                                icon={<CompressArrowsAltIcon />}
                                onClick={() => setModal({ type: "compress", entries: selectedEntries })}
                            >
                                {t.compress}
                            </Button>
                            <Button
                                variant="danger"
                                size="sm"
                                icon={<TrashIcon />}
                                onClick={() => setModal({ type: "delete", entries: selectedEntries })}
                            >
                                {t.delete}
                            </Button>
                            <Button
                                variant="link"
                                size="sm"
                                onClick={() => setSelectedPaths(new Set())}
                            >
                                {t.clearSelection}
                            </Button>
                        </div>
                    )}

                    {/* Upload Progress Banner */}
                    {uploadProgress && (
                        <div className="cfv-upload-progress">
                            <Progress
                                value={uploadProgress.percent}
                                title={`${t.uploading} (${uploadProgress.fileIndex}/${uploadProgress.totalFiles}): ${uploadProgress.fileName}`}
                                measureLocation={ProgressMeasureLocation.outside}
                            />
                        </div>
                    )}
                </PageSection>

                {/* Main Workspace + Collapsible Preview Drawer */}
                <PageSection hasBodyWrapper={false} isFilled padding={{ default: "noPadding" }} className="cfv-main-section">
                    <Drawer isExpanded={previewOpen} isInline className="cfv-drawer">
                        <DrawerContent panelContent={previewDrawerPanel}>
                            <DrawerContentBody className="cfv-list-body">
                                <div ref={listScrollRef} className="cfv-list-scroll">
                                    {loading ? (
                                        <div className="cfv-center-state">
                                            <Spinner size="xl" aria-label={t.loading} />
                                        </div>
                                    ) : dirError ? (
                                        <div className="cfv-error-pad">
                                            <Alert variant="danger" isInline title={dirError} />
                                        </div>
                                    ) : visibleEntries.length === 0 ? (
                                        <EmptyState
                                            headingLevel="h4"
                                            titleText={searchQuery ? t.noMatches : t.emptyDir}
                                            icon={FolderIcon}
                                        >
                                            <EmptyStateBody />
                                        </EmptyState>
                                    ) : viewMode === "list" ? (
                                        <FileListView
                                            entries={visibleEntries}
                                            selectedPaths={selectedPaths}
                                            activeEntryPath={previewEntry?.path || null}
                                            sortBy={sortBy}
                                            sortDir={sortDir}
                                            onSortChange={(col, dir) => {
                                                setSortBy(col);
                                                setSortDir(dir);
                                            }}
                                            onToggleSelect={(path, checked) => {
                                                setSelectedPaths((prev) => {
                                                    const next = new Set(prev);
                                                    if (checked) next.add(path);
                                                    else next.delete(path);
                                                    return next;
                                                });
                                            }}
                                            onToggleSelectAll={(checked) => {
                                                if (checked) {
                                                    setSelectedPaths(new Set(visibleEntries.map((e) => e.path)));
                                                } else {
                                                    setSelectedPaths(new Set());
                                                }
                                            }}
                                            actions={entryActions}
                                            t={t}
                                        />
                                    ) : (
                                        <FileGridView
                                            entries={visibleEntries}
                                            selectedPaths={selectedPaths}
                                            activeEntryPath={previewEntry?.path || null}
                                            thumbnailsEnabled={thumbnailsEnabled}
                                            onToggleSelect={(path, checked) => {
                                                setSelectedPaths((prev) => {
                                                    const next = new Set(prev);
                                                    if (checked) next.add(path);
                                                    else next.delete(path);
                                                    return next;
                                                });
                                            }}
                                            actions={entryActions}
                                            t={t}
                                        />
                                    )}
                                </div>
                                <HorizontalScrollBar
                                    targetRef={listScrollRef}
                                    depsKey={`${currentDir}:${visibleEntries.length}:${viewMode}:${previewOpen}`}
                                />
                            </DrawerContentBody>
                        </DrawerContent>
                    </Drawer>
                </PageSection>
            </Page>

            {/* Fullscreen Preview / Editor Modal */}
            <Modal
                isOpen={fullscreenOpen}
                onClose={() => {
                    if (!confirmLeaveDirty()) return;
                    setEditorDirty(false);
                    setFullscreenOpen(false);
                }}
                className="cfv-fullscreen-modal"
                aria-label={previewEntry?.name || t.preview}
            >
                <ModalHeader
                    title={previewEntry?.name || t.preview}
                    description={previewEntry?.path}
                />
                <ModalBody className="cfv-fullscreen-modal-body">
                    {fullscreenOpen && (
                        <PreviewContent
                            entry={previewEntry}
                            imageEntries={imageEntries}
                            initialEditMode={fullscreenEdit}
                            onSelectEntry={(next) => {
                                if (!confirmLeaveDirty()) return;
                                setEditorDirty(false);
                                setPreviewEntry(next);
                            }}
                            onOpenDir={(dir) => {
                                setFullscreenOpen(false);
                                navigateTo(dir.path);
                            }}
                            onDownload={handleDownloadEntry}
                            onDownloadArchive={(e, fmt) => handleDownloadArchiveEntries([e], fmt)}
                            onExtract={(e, ask) => {
                                setFullscreenOpen(false);
                                entryActions.onExtract(e, ask);
                            }}
                            onSaved={() => loadDir(currentDir, false)}
                            onDirtyChange={setEditorDirty}
                            onNotify={notify}
                            t={t}
                        />
                    )}
                </ModalBody>
            </Modal>

            {/* Operation Modals */}
            <ActionModals
                modal={modal}
                currentDir={currentDir}
                busy={actionBusy}
                t={t}
                onClose={() => setModal({ type: "none" })}
                onCreateFile={(name) =>
                    runAction(() => createEmptyFile(joinPath(currentDir, name)), t.operationDone)
                }
                onCreateFolder={(name) =>
                    runAction(() => createDirectory(joinPath(currentDir, name)), t.operationDone)
                }
                onRename={(entry, newName) =>
                    runAction(
                        () => renameEntry(entry.path, joinPath(dirname(entry.path), newName)),
                        t.operationDone
                    )
                }
                onDelete={(items) =>
                    runAction(async () => {
                        await deleteEntries(items.map((i) => i.path));
                        if (previewEntry && items.some((i) => i.path === previewEntry.path)) {
                            setPreviewEntry(null);
                            setPreviewOpen(false);
                        }
                    }, t.operationDone)
                }
                onCopy={(items, targetDir) =>
                    runAction(
                        () => copyEntries(items.map((i) => i.path), targetDir),
                        t.operationDone
                    )
                }
                onMove={(items, targetDir) =>
                    runAction(
                        () => moveEntries(items.map((i) => i.path), targetDir),
                        t.operationDone
                    )
                }
                onChmod={(items, mode, owner, group, recursive) =>
                    runAction(
                        () =>
                            changePermissions(
                                items.map((i) => i.path),
                                mode,
                                owner,
                                group,
                                recursive
                            ),
                        t.operationDone
                    )
                }
                onCompress={(items, filename, fmt) =>
                    runAction(
                        () =>
                            compressEntries(
                                currentDir,
                                items.map((i) => i.name),
                                filename,
                                fmt
                            ),
                        t.operationDone
                    )
                }
                onExtract={(entry, targetDir) =>
                    runAction(() => extractArchive(entry.path, targetDir), t.operationDone)
                }
            />

            {/* Full-window Drag & Drop Upload Overlay */}
            {dragging && (
                <div className="cfv-drop-overlay">
                    <div className="cfv-drop-box">
                        <UploadIcon className="cfv-drop-icon" />
                        <div className="cfv-drop-title">{t.dropFilesTitle}</div>
                        <div className="cfv-drop-sub">{t.dropFilesSub(currentDir)}</div>
                    </div>
                </div>
            )}

            {/* Toast Notifications */}
            <AlertGroup isToast isLiveRegion>
                {toasts.map((item) => (
                    <Alert
                        key={item.id}
                        variant={item.variant}
                        title={item.message}
                        actionClose={
                            <AlertActionCloseButton
                                onClose={() =>
                                    setToasts((prev) => prev.filter((x) => x.id !== item.id))
                                }
                            />
                        }
                    />
                ))}
            </AlertGroup>
        </div>
    );
};
