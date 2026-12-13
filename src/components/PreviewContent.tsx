import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    Alert,
    Button,
    EmptyState,
    EmptyStateActions,
    EmptyStateBody,
    EmptyStateFooter,
    Label,
    Spinner,
    ToggleGroup,
    ToggleGroupItem,
} from "@patternfly/react-core";
import { FastTooltip } from "./FastTooltip";
import {
    AngleLeftIcon,
    AngleRightIcon,
    DownloadIcon,
    EditIcon,
    EyeIcon,
    FolderOpenIcon,
    RedoIcon,
    SaveIcon,
    SearchMinusIcon,
    SearchPlusIcon,
    UndoIcon,
} from "@patternfly/react-icons";
import { marked } from "marked";
import DOMPurify from "dompurify";
import {
    FileEntry,
    formatCockpitError,
    readFileAsBlobUrl,
    readTextFile,
    readTextHead,
    writeTextFile,
} from "../lib/cockpit";
import {
    formatBytes,
    formatDate,
    formatModeString,
    IMAGE_PREVIEW_LIMIT,
    isExtractableArchive,
    isTextEditable,
    MEDIA_PREVIEW_LIMIT,
    TEXT_HEAD_LIMIT,
    TEXT_PREVIEW_LIMIT,
} from "../lib/fileTypes";
import { highlightCode } from "../lib/highlight";
import { Strings } from "../i18n";
import { FileTypeIcon } from "./FileIcon";
import { CodeEditor } from "./CodeEditor";

interface Props {
    entry: FileEntry | null;
    imageEntries: FileEntry[];
    initialEditMode?: boolean;
    onSelectEntry: (entry: FileEntry) => void;
    onOpenDir: (entry: FileEntry) => void;
    onDownload: (entry: FileEntry) => void;
    onDownloadArchive: (entry: FileEntry, format: "tar.gz" | "zip") => void;
    onExtract: (entry: FileEntry, askTarget: boolean) => void;
    onSaved: () => void;
    onDirtyChange?: (dirty: boolean) => void;
    onNotify: (variant: "success" | "danger" | "info", msg: string) => void;
    t: Strings;
}

type LoadState =
    | { status: "idle" }
    | { status: "loading"; loadedBytes?: number }
    | { status: "error"; message: string }
    | { status: "tooLarge"; limit: number; kind: "text" | "media" }
    | { status: "binary" }
    | { status: "text"; content: string; truncated: boolean }
    | { status: "media"; url: string; mimeType: string };

const MIN_ZOOM = 0.1;
const MAX_ZOOM = 8;

export const PreviewContent: React.FC<Props> = ({
    entry,
    imageEntries,
    initialEditMode = false,
    onSelectEntry,
    onOpenDir,
    onDownload,
    onDownloadArchive,
    onExtract,
    onSaved,
    onDirtyChange,
    onNotify,
    t,
}) => {
    const [loadState, setLoadState] = useState<LoadState>({ status: "idle" });
    const [viewMode, setViewMode] = useState<"rendered" | "source" | "edit">("rendered");
    const [editorValue, setEditorValue] = useState("");
    const [saving, setSaving] = useState(false);

    // Image controls (zoom, rotate, mouse pan)
    const [zoom, setZoom] = useState(1);
    const [rotation, setRotation] = useState(0);
    const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
    const [isPanning, setIsPanning] = useState(false);
    const [imgDims, setImgDims] = useState<{ w: number; h: number } | null>(null);

    const blobUrlRef = useRef<string | null>(null);
    const imageStageRef = useRef<HTMLDivElement | null>(null);
    const panStartRef = useRef<{ clientX: number; clientY: number; x: number; y: number } | null>(null);

    const revokeBlob = useCallback(() => {
        if (blobUrlRef.current) {
            URL.revokeObjectURL(blobUrlRef.current);
            blobUrlRef.current = null;
        }
    }, []);

    const isDirty =
        viewMode === "edit" &&
        loadState.status === "text" &&
        !loadState.truncated &&
        editorValue !== loadState.content;

    useEffect(() => {
        onDirtyChange?.(isDirty);
    }, [isDirty, onDirtyChange]);

    // Load file whenever entry changes
    useEffect(() => {
        revokeBlob();
        setZoom(1);
        setRotation(0);
        setPan({ x: 0, y: 0 });
        setIsPanning(false);
        setImgDims(null);

        if (!entry) {
            setLoadState({ status: "idle" });
            return;
        }

        if (entry.isDir) {
            setLoadState({ status: "idle" });
            return;
        }

        if (entry.category === "binary" || entry.category === "archive") {
            setLoadState({ status: "binary" });
            return;
        }

        const controller = new AbortController();

        if (entry.category === "image" || entry.category === "audio" || entry.category === "video") {
            const limit = entry.category === "image" ? IMAGE_PREVIEW_LIMIT : MEDIA_PREVIEW_LIMIT;
            if (entry.size > limit) {
                setLoadState({ status: "tooLarge", limit, kind: "media" });
                return;
            }
            setLoadState({ status: "loading", loadedBytes: 0 });
            readFileAsBlobUrl(entry.path, entry.name, {
                maxBytes: limit,
                signal: controller.signal,
                onProgress: (loaded) => {
                    setLoadState((prev) =>
                        prev.status === "loading" ? { status: "loading", loadedBytes: loaded } : prev
                    );
                },
            })
                .then(({ url, mimeType }) => {
                    if (controller.signal.aborted) {
                        URL.revokeObjectURL(url);
                        return;
                    }
                    blobUrlRef.current = url;
                    setLoadState({ status: "media", url, mimeType });
                })
                .catch((err) => {
                    if (controller.signal.aborted) return;
                    setLoadState({ status: "error", message: formatCockpitError(err) });
                });

            return () => {
                controller.abort();
                revokeBlob();
            };
        }

        // Text / Code / Markdown
        setViewMode(
            initialEditMode
                ? "edit"
                : entry.category === "markdown"
                  ? "rendered"
                  : "source"
        );

        if (entry.size > TEXT_PREVIEW_LIMIT) {
            setLoadState({ status: "tooLarge", limit: TEXT_PREVIEW_LIMIT, kind: "text" });
            return;
        }

        setLoadState({ status: "loading" });
        readTextFile(entry.path, TEXT_PREVIEW_LIMIT, controller.signal)
            .then(({ content, isBinary }) => {
                if (controller.signal.aborted) return;
                if (isBinary) {
                    setLoadState({ status: "binary" });
                } else {
                    setLoadState({ status: "text", content, truncated: false });
                    setEditorValue(content);
                }
            })
            .catch((err) => {
                if (controller.signal.aborted) return;
                setLoadState({ status: "error", message: formatCockpitError(err) });
            });

        return () => {
            controller.abort();
        };
    }, [entry?.path, entry?.mtime, entry?.size, initialEditMode, revokeBlob]);

    useEffect(() => {
        return () => revokeBlob();
    }, [revokeBlob]);

    // Attach non-passive wheel listener for smooth mouse-wheel zoom on image stage
    useEffect(() => {
        const stage = imageStageRef.current;
        if (!stage || loadState.status !== "media" || entry?.category !== "image") return;

        const onWheel = (e: WheelEvent) => {
            e.preventDefault();
            const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
            setZoom((prev) => {
                const next = +(prev * factor).toFixed(3);
                return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, next));
            });
        };

        stage.addEventListener("wheel", onWheel, { passive: false });
        return () => stage.removeEventListener("wheel", onWheel);
    }, [loadState.status, entry?.category, entry?.path]);

    const handleLoadTextHead = async () => {
        if (!entry) return;
        setLoadState({ status: "loading" });
        try {
            const { content, isBinary } = await readTextHead(entry.path, TEXT_HEAD_LIMIT);
            if (isBinary) {
                setLoadState({ status: "binary" });
            } else {
                setViewMode(entry.category === "markdown" ? "rendered" : "source");
                setLoadState({ status: "text", content, truncated: true });
                setEditorValue(content);
            }
        } catch (err) {
            setLoadState({ status: "error", message: formatCockpitError(err) });
        }
    };

    const handleForceLoadMedia = async () => {
        if (!entry) return;
        revokeBlob();
        setLoadState({ status: "loading", loadedBytes: 0 });
        try {
            const { url, mimeType } = await readFileAsBlobUrl(entry.path, entry.name, {
                onProgress: (loaded) => {
                    setLoadState((prev) =>
                        prev.status === "loading" ? { status: "loading", loadedBytes: loaded } : prev
                    );
                },
            });
            blobUrlRef.current = url;
            setLoadState({ status: "media", url, mimeType });
        } catch (err) {
            setLoadState({ status: "error", message: formatCockpitError(err) });
        }
    };

    const handleSave = useCallback(async () => {
        if (!entry || loadState.status !== "text" || loadState.truncated || saving) return;
        setSaving(true);
        try {
            await writeTextFile(entry.path, editorValue);
            setLoadState({ status: "text", content: editorValue, truncated: false });
            onNotify("success", `${t.saved}: ${entry.name}`);
            onSaved();
        } catch (err) {
            onNotify("danger", `${t.errorPrefix}${formatCockpitError(err)}`);
        } finally {
            setSaving(false);
        }
    }, [entry, loadState, saving, editorValue, onNotify, onSaved, t]);

    // Image gallery index & keyboard navigation
    const imageIndex = useMemo(() => {
        if (!entry || entry.category !== "image") return -1;
        return imageEntries.findIndex((e) => e.path === entry.path);
    }, [entry, imageEntries]);

    const goPrevImage = useCallback(() => {
        if (imageIndex > 0) {
            onSelectEntry(imageEntries[imageIndex - 1]);
        }
    }, [imageIndex, imageEntries, onSelectEntry]);

    const goNextImage = useCallback(() => {
        if (imageIndex >= 0 && imageIndex < imageEntries.length - 1) {
            onSelectEntry(imageEntries[imageIndex + 1]);
        }
    }, [imageIndex, imageEntries, onSelectEntry]);

    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if (viewMode === "edit" && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
                e.preventDefault();
                handleSave();
                return;
            }
            const tag = (e.target as HTMLElement)?.tagName;
            if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
            if (entry?.category === "image") {
                if (e.key === "ArrowLeft") {
                    e.preventDefault();
                    goPrevImage();
                } else if (e.key === "ArrowRight") {
                    e.preventDefault();
                    goNextImage();
                }
            }
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [viewMode, handleSave, entry?.category, goPrevImage, goNextImage]);

    // Highlighted code HTML & sticky line-number gutter (avoids creating 10,000+ <tr><td> DOM nodes)
    const { highlightedHtml, gutterLines } = useMemo(() => {
        if (!entry || loadState.status !== "text" || viewMode !== "source") {
            return { highlightedHtml: "", gutterLines: "" };
        }
        const content = loadState.content;
        const html = highlightCode(content, entry.name, 300_000);
        let lines = 1;
        for (let i = 0; i < content.length; i++) {
            if (content.charCodeAt(i) === 10) lines++;
        }
        const nums = new Array<string>(lines);
        for (let i = 0; i < lines; i++) {
            nums[i] = String(i + 1);
        }
        return {
            highlightedHtml: content.endsWith("\n") ? `${html}\n ` : html || " ",
            gutterLines: nums.join("\n"),
        };
    }, [entry, loadState, viewMode]);

    // Rendered Markdown HTML memo
    const renderedMarkdown = useMemo(() => {
        if (!entry || entry.category !== "markdown" || loadState.status !== "text" || viewMode !== "rendered") {
            return "";
        }
        const rawHtml = marked.parse(loadState.content, {
            gfm: true,
            breaks: false,
            async: false,
        }) as string;
        return DOMPurify.sanitize(rawHtml);
    }, [entry, loadState, viewMode]);

    if (!entry) {
        return (
            <EmptyState headingLevel="h4" titleText={t.selectFilePrompt} icon={EyeIcon}>
                <EmptyStateBody />
            </EmptyState>
        );
    }

    if (entry.isDir) {
        return (
            <div className="cfv-preview-meta-view">
                <EmptyState headingLevel="h4" titleText={entry.name} icon={FolderOpenIcon}>
                    <EmptyStateBody>
                        <div className="cfv-meta-table">
                            <div><strong>{t.permissions}:</strong> <code>{formatModeString(entry.mode, true, entry.isSymlink)}</code></div>
                            <div><strong>{t.owner}:</strong> {entry.owner}:{entry.group}</div>
                            <div><strong>{t.modified}:</strong> {formatDate(entry.mtime)}</div>
                        </div>
                    </EmptyStateBody>
                    <EmptyStateFooter>
                        <EmptyStateActions>
                            <Button variant="primary" onClick={() => onOpenDir(entry)}>
                                {t.openDir}
                            </Button>
                            <Button variant="secondary" icon={<DownloadIcon />} onClick={() => onDownloadArchive(entry, "tar.gz")}>
                                {t.downloadTarGz}
                            </Button>
                            <Button variant="secondary" icon={<DownloadIcon />} onClick={() => onDownloadArchive(entry, "zip")}>
                                {t.downloadZip}
                            </Button>
                        </EmptyStateActions>
                    </EmptyStateFooter>
                </EmptyState>
            </div>
        );
    }

    if (loadState.status === "loading") {
        return (
            <div className="cfv-preview-center">
                <Spinner size="lg" aria-label={t.loading} />
                <div className="cfv-preview-loading-text">
                    {t.loading}
                    {loadState.loadedBytes ? ` (${formatBytes(loadState.loadedBytes)})` : ""}
                </div>
            </div>
        );
    }

    if (loadState.status === "error") {
        return (
            <div className="cfv-preview-pad">
                <Alert variant="danger" isInline title={loadState.message} />
            </div>
        );
    }

    if (loadState.status === "tooLarge") {
        return (
            <div className="cfv-preview-meta-view">
                <EmptyState headingLevel="h4" titleText={t.fileTooLargeTitle}>
                    <EmptyStateBody>
                        {t.fileTooLargeDesc(formatBytes(entry.size), formatBytes(loadState.limit))}
                    </EmptyStateBody>
                    <EmptyStateFooter>
                        <EmptyStateActions>
                            {loadState.kind === "text" ? (
                                <Button variant="primary" onClick={handleLoadTextHead}>
                                    {t.previewHead}
                                </Button>
                            ) : (
                                <Button variant="primary" onClick={handleForceLoadMedia}>
                                    {t.forceLoadMedia}
                                </Button>
                            )}
                            <Button variant="secondary" icon={<DownloadIcon />} onClick={() => onDownload(entry)}>
                                {t.download}
                            </Button>
                        </EmptyStateActions>
                    </EmptyStateFooter>
                </EmptyState>
            </div>
        );
    }

    if (loadState.status === "binary") {
        const extractable = isExtractableArchive(entry.name);
        return (
            <div className="cfv-preview-meta-view">
                <EmptyState headingLevel="h4" titleText={t.binaryFileTitle}>
                    <EmptyStateBody>
                        <div className="cfv-binary-icon-wrap">
                            <FileTypeIcon category={entry.category} size="lg" />
                        </div>
                        <p>{t.binaryFileDesc}</p>
                        <div className="cfv-meta-table">
                            <div><strong>{t.size}:</strong> {formatBytes(entry.size)}</div>
                            <div><strong>{t.permissions}:</strong> <code>{formatModeString(entry.mode, false, entry.isSymlink)}</code></div>
                            <div><strong>{t.owner}:</strong> {entry.owner}:{entry.group}</div>
                            <div><strong>{t.modified}:</strong> {formatDate(entry.mtime)}</div>
                        </div>
                    </EmptyStateBody>
                    <EmptyStateFooter>
                        <EmptyStateActions>
                            <Button variant="primary" icon={<DownloadIcon />} onClick={() => onDownload(entry)}>
                                {t.download}
                            </Button>
                            {extractable && (
                                <>
                                    <Button variant="secondary" onClick={() => onExtract(entry, false)}>
                                        {t.extract}
                                    </Button>
                                    <Button variant="secondary" onClick={() => onExtract(entry, true)}>
                                        {t.extractTo}
                                    </Button>
                                </>
                            )}
                        </EmptyStateActions>
                    </EmptyStateFooter>
                </EmptyState>
            </div>
        );
    }

    // IMAGE PREVIEW (wheel zoom + left-drag pan + double-click toggle zoom)
    if (loadState.status === "media" && entry.category === "image") {
        return (
            <div className="cfv-image-viewer">
                <div className="cfv-preview-subbar">
                    <div className="cfv-preview-subbar-group">
                        <FastTooltip content={t.zoomOut}>
                            <Button
                                variant="plain"
                                aria-label={t.zoomOut}
                                onClick={() => setZoom((z) => Math.max(MIN_ZOOM, +(z / 1.25).toFixed(3)))}
                            >
                                <SearchMinusIcon />
                            </Button>
                        </FastTooltip>
                        <span className="cfv-zoom-label">{Math.round(zoom * 100)}%</span>
                        <FastTooltip content={t.zoomIn}>
                            <Button
                                variant="plain"
                                aria-label={t.zoomIn}
                                onClick={() => setZoom((z) => Math.min(MAX_ZOOM, +(z * 1.25).toFixed(3)))}
                            >
                                <SearchPlusIcon />
                            </Button>
                        </FastTooltip>
                        <FastTooltip content={t.resetZoom}>
                            <Button
                                variant="plain"
                                aria-label={t.resetZoom}
                                onClick={() => {
                                    setZoom(1);
                                    setRotation(0);
                                    setPan({ x: 0, y: 0 });
                                }}
                            >
                                <UndoIcon />
                            </Button>
                        </FastTooltip>
                        <FastTooltip content={t.rotateRight}>
                            <Button
                                variant="plain"
                                aria-label={t.rotateRight}
                                onClick={() => setRotation((r) => (r + 90) % 360)}
                            >
                                <RedoIcon />
                            </Button>
                        </FastTooltip>
                    </div>

                    <div className="cfv-preview-subbar-group">
                        {imgDims && (
                            <Label isCompact color="grey">
                                {imgDims.w} × {imgDims.h}
                            </Label>
                        )}
                        <Label isCompact color="grey">
                            {formatBytes(entry.size)}
                        </Label>
                        {imageEntries.length > 1 && imageIndex >= 0 && (
                            <>
                                <FastTooltip content={t.prevImage}>
                                    <Button
                                        variant="plain"
                                        aria-label={t.prevImage}
                                        isDisabled={imageIndex <= 0}
                                        onClick={goPrevImage}
                                    >
                                        <AngleLeftIcon />
                                    </Button>
                                </FastTooltip>
                                <span className="cfv-gallery-counter">
                                    {t.imageIndex(imageIndex + 1, imageEntries.length)}
                                </span>
                                <FastTooltip content={t.nextImage}>
                                    <Button
                                        variant="plain"
                                        aria-label={t.nextImage}
                                        isDisabled={imageIndex >= imageEntries.length - 1}
                                        onClick={goNextImage}
                                    >
                                        <AngleRightIcon />
                                    </Button>
                                </FastTooltip>
                            </>
                        )}
                    </div>
                </div>

                <div
                    ref={imageStageRef}
                    className={`cfv-image-stage ${isPanning ? "cfv-image-stage--panning" : ""}`}
                    onDragStart={(e) => e.preventDefault()}
                    onPointerDown={(e) => {
                        if (e.button !== 0) return;
                        e.preventDefault();
                        e.currentTarget.setPointerCapture(e.pointerId);
                        panStartRef.current = {
                            clientX: e.clientX,
                            clientY: e.clientY,
                            x: pan.x,
                            y: pan.y,
                        };
                        setIsPanning(true);
                    }}
                    onPointerMove={(e) => {
                        if (!panStartRef.current) return;
                        const dx = e.clientX - panStartRef.current.clientX;
                        const dy = e.clientY - panStartRef.current.clientY;
                        setPan({
                            x: panStartRef.current.x + dx,
                            y: panStartRef.current.y + dy,
                        });
                    }}
                    onPointerUp={(e) => {
                        if (!panStartRef.current) return;
                        panStartRef.current = null;
                        setIsPanning(false);
                        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                            e.currentTarget.releasePointerCapture(e.pointerId);
                        }
                    }}
                    onPointerCancel={() => {
                        panStartRef.current = null;
                        setIsPanning(false);
                    }}
                    onDoubleClick={() => {
                        if (zoom === 1 && pan.x === 0 && pan.y === 0) {
                            setZoom(2);
                        } else {
                            setZoom(1);
                            setPan({ x: 0, y: 0 });
                        }
                    }}
                >
                    <img
                        src={loadState.url}
                        alt={entry.name}
                        draggable={false}
                        className="cfv-image-el"
                        style={{
                            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom}) rotate(${rotation}deg)`,
                            transition: isPanning ? "none" : "transform 0.1s ease-out",
                        }}
                        onLoad={(e) => {
                            const img = e.currentTarget;
                            setImgDims({ w: img.naturalWidth, h: img.naturalHeight });
                        }}
                    />
                </div>
            </div>
        );
    }

    // AUDIO PREVIEW
    if (loadState.status === "media" && entry.category === "audio") {
        return (
            <div className="cfv-media-stage">
                <div className="cfv-audio-card">
                    <FileTypeIcon category="audio" size="lg" />
                    <div className="cfv-audio-title">{entry.name}</div>
                    <div className="cfv-audio-meta">{formatBytes(entry.size)} · {loadState.mimeType}</div>
                    <audio controls src={loadState.url} className="cfv-audio-player" />
                </div>
            </div>
        );
    }

    // VIDEO PREVIEW
    if (loadState.status === "media" && entry.category === "video") {
        return (
            <div className="cfv-media-stage">
                <video controls src={loadState.url} className="cfv-video-player" />
            </div>
        );
    }

    // TEXT / CODE / MARKDOWN PREVIEW & EDITOR
    if (loadState.status === "text") {
        const isMd = entry.category === "markdown";
        const canEdit = !loadState.truncated && isTextEditable(entry.category);
        const lineCount = (viewMode === "edit" ? editorValue : loadState.content).split("\n").length;

        return (
            <div className="cfv-text-viewer">
                <div className="cfv-preview-subbar">
                    <div className="cfv-preview-subbar-group">
                        <ToggleGroup aria-label="Text view mode" isCompact>
                            {isMd && (
                                <ToggleGroupItem
                                    text={t.renderedView}
                                    isSelected={viewMode === "rendered"}
                                    onChange={() => {
                                        if (isDirty && !window.confirm(t.unsavedConfirm)) return;
                                        setViewMode("rendered");
                                    }}
                                />
                            )}
                            <ToggleGroupItem
                                text={isMd ? t.sourceView : t.preview}
                                icon={<EyeIcon />}
                                isSelected={viewMode === "source"}
                                onChange={() => {
                                    if (isDirty && !window.confirm(t.unsavedConfirm)) return;
                                    setViewMode("source");
                                }}
                            />
                            {canEdit && (
                                <ToggleGroupItem
                                    text={t.edit}
                                    icon={<EditIcon />}
                                    isSelected={viewMode === "edit"}
                                    onChange={() => {
                                        setEditorValue(loadState.content);
                                        setViewMode("edit");
                                    }}
                                />
                            )}
                        </ToggleGroup>

                        <Label isCompact color="grey">
                            {t.linesCount(lineCount)}
                        </Label>
                        <Label isCompact color="grey">
                            {formatBytes(entry.size)}
                        </Label>
                        {isDirty && (
                            <Label isCompact color="orange">
                                {t.unsavedChanges}
                            </Label>
                        )}
                    </div>

                    {viewMode === "edit" && (
                        <div className="cfv-preview-subbar-group">
                            <Button
                                variant="primary"
                                size="sm"
                                icon={<SaveIcon />}
                                isLoading={saving}
                                isDisabled={!isDirty || saving}
                                onClick={handleSave}
                            >
                                {saving ? t.saving : t.save}
                            </Button>
                            <Button
                                variant="link"
                                size="sm"
                                isDisabled={saving}
                                onClick={() => {
                                    if (isDirty && !window.confirm(t.unsavedConfirm)) return;
                                    setEditorValue(loadState.content);
                                    setViewMode(isMd ? "rendered" : "source");
                                }}
                            >
                                {t.cancel}
                            </Button>
                        </div>
                    )}
                </div>

                {loadState.truncated && (
                    <Alert variant="warning" isInline isPlain title={t.truncatedNotice} className="cfv-truncated-alert" />
                )}

                {viewMode === "edit" ? (
                    <CodeEditor
                        value={editorValue}
                        fileName={entry.name}
                        onChange={setEditorValue}
                    />
                ) : viewMode === "rendered" && isMd ? (
                    <div
                        className="cfv-markdown-body"
                        dangerouslySetInnerHTML={{ __html: renderedMarkdown }}
                    />
                ) : (
                    <div className="cfv-code-scroll">
                        <div className="cfv-code-viewer-inner">
                            <div className="cfv-code-gutter" aria-hidden="true">
                                {gutterLines}
                            </div>
                            <pre
                                className="cfv-code-pre hljs"
                                dangerouslySetInnerHTML={{ __html: highlightedHtml }}
                            />
                        </div>
                    </div>
                )}
            </div>
        );
    }

    return null;
};
