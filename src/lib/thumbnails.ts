import { hasServerPillow, readBinaryBlob, readServerThumbnailBlob } from "./cockpit";
import { getExtension, getMimeType, IMAGE_THUMB_LIMIT } from "./fileTypes";

const MAX_CONCURRENT = 3;
const MAX_CACHE_SIZE = 120;
const THUMB_MAX_DIM = 320;
const CLIENT_DOWNSCALE_THRESHOLD = 48 * 1024; // Downscale raster images > 48 KB

interface QueueItem {
    key: string;
    filePath: string;
    fileName: string;
    size: number;
    signal?: AbortSignal;
    resolve: (url: string | null) => void;
}

/**
 * Downscales a raster image Blob to at most `maxDim` px using createImageBitmap + Canvas,
 * immediately releasing the full-resolution decoded bitmap and source Blob memory.
 */
async function downscaleBlobToThumbnail(sourceBlob: Blob, fileName: string, maxDim = THUMB_MAX_DIM): Promise<Blob> {
    const ext = getExtension(fileName);
    // Keep vector/animated/icon formats intact
    if (ext === "svg" || ext === "ico" || ext === "gif" || sourceBlob.size <= CLIENT_DOWNSCALE_THRESHOLD) {
        return sourceBlob;
    }
    if (typeof createImageBitmap !== "function") {
        return sourceBlob;
    }

    let bitmap: ImageBitmap | null = null;
    try {
        bitmap = await createImageBitmap(sourceBlob);
        const { width, height } = bitmap;
        if (width <= maxDim && height <= maxDim) {
            return sourceBlob;
        }
        const scale = maxDim / Math.max(width, height);
        const targetW = Math.max(1, Math.round(width * scale));
        const targetH = Math.max(1, Math.round(height * scale));

        const canvas = document.createElement("canvas");
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext("2d");
        if (!ctx) return sourceBlob;
        ctx.drawImage(bitmap, 0, 0, targetW, targetH);

        const thumbBlob = await new Promise<Blob | null>((resolve) =>
            canvas.toBlob((b) => resolve(b), "image/webp", 0.78)
        );
        if (thumbBlob) return thumbBlob;

        const jpegBlob = await new Promise<Blob | null>((resolve) =>
            canvas.toBlob((b) => resolve(b), "image/jpeg", 0.78)
        );
        return jpegBlob || sourceBlob;
    } catch {
        return sourceBlob;
    } finally {
        bitmap?.close();
    }
}

/**
 * Concurrency-limited, cancellable, LRU-cached thumbnail manager for Grid View.
 * - Uses server-side Pillow thumbnailing when available (~15 KB transfer per image).
 * - Otherwise fetches via zero-copy Blob and downscales client-side to 320px WebP/JPEG
 *   so cached thumbnails consume ~2 MB total instead of hundreds of MB of decoded 4K bitmaps.
 */
class ThumbnailManager {
    private cache = new Map<string, string>();
    private inflight = new Map<string, Promise<string | null>>();
    private queue: QueueItem[] = [];
    private activeCount = 0;

    getCached(key: string): string | undefined {
        const url = this.cache.get(key);
        if (url) {
            this.cache.delete(key);
            this.cache.set(key, url);
        }
        return url;
    }

    load(
        filePath: string,
        fileName: string,
        size: number,
        mtime: number,
        signal?: AbortSignal
    ): Promise<string | null> {
        if (size <= 0 || size > IMAGE_THUMB_LIMIT || signal?.aborted) {
            return Promise.resolve(null);
        }
        const key = `${filePath}:${size}:${mtime}`;
        const cached = this.getCached(key);
        if (cached) return Promise.resolve(cached);

        const existing = this.inflight.get(key);
        if (existing) return existing;

        const promise = new Promise<string | null>((resolve) => {
            const item: QueueItem = { key, filePath, fileName, size, signal, resolve };

            if (signal) {
                signal.addEventListener(
                    "abort",
                    () => {
                        const idx = this.queue.indexOf(item);
                        if (idx !== -1) {
                            this.queue.splice(idx, 1);
                            this.inflight.delete(key);
                            resolve(null);
                        }
                    },
                    { once: true }
                );
            }

            this.queue.push(item);
            this.drain();
        });

        this.inflight.set(key, promise);
        return promise;
    }

    private async fetchThumbnail(item: QueueItem): Promise<string | null> {
        if (item.signal?.aborted) return null;

        const ext = getExtension(item.fileName);
        const canServerThumb =
            ext !== "svg" && ext !== "ico" && ext !== "gif" && item.size > CLIENT_DOWNSCALE_THRESHOLD;

        if (canServerThumb && (await hasServerPillow())) {
            if (item.signal?.aborted) return null;
            try {
                const serverBlob = await readServerThumbnailBlob(item.filePath, THUMB_MAX_DIM, item.signal);
                if (item.signal?.aborted) return null;
                const url = URL.createObjectURL(serverBlob);
                this.putCache(item.key, url);
                return url;
            } catch {
                if (item.signal?.aborted) return null;
                // Fall through to client-side fetch + downscale
            }
        }

        const { blob } = await readBinaryBlob(item.filePath, getMimeType(item.fileName), {
            maxBytes: IMAGE_THUMB_LIMIT,
            signal: item.signal,
        });
        if (item.signal?.aborted) return null;

        const thumbBlob = await downscaleBlobToThumbnail(blob, item.fileName, THUMB_MAX_DIM);
        if (item.signal?.aborted) return null;

        const url = URL.createObjectURL(thumbBlob);
        this.putCache(item.key, url);
        return url;
    }

    private drain(): void {
        while (this.activeCount < MAX_CONCURRENT && this.queue.length > 0) {
            const item = this.queue.shift()!;
            if (item.signal?.aborted) {
                this.inflight.delete(item.key);
                item.resolve(null);
                continue;
            }
            this.activeCount++;
            this.fetchThumbnail(item)
                .then((url) => item.resolve(url))
                .catch(() => item.resolve(null))
                .finally(() => {
                    this.inflight.delete(item.key);
                    this.activeCount--;
                    this.drain();
                });
        }
    }

    private putCache(key: string, url: string): void {
        if (this.cache.has(key)) {
            const old = this.cache.get(key)!;
            if (old !== url) URL.revokeObjectURL(old);
            this.cache.delete(key);
        }
        this.cache.set(key, url);
        while (this.cache.size > MAX_CACHE_SIZE) {
            const oldestKey = this.cache.keys().next().value;
            if (oldestKey === undefined) break;
            const oldestUrl = this.cache.get(oldestKey)!;
            URL.revokeObjectURL(oldestUrl);
            this.cache.delete(oldestKey);
        }
    }

    clearQueue(): void {
        while (this.queue.length > 0) {
            const item = this.queue.shift()!;
            this.inflight.delete(item.key);
            item.resolve(null);
        }
    }

    clearAll(): void {
        this.clearQueue();
        for (const url of this.cache.values()) {
            URL.revokeObjectURL(url);
        }
        this.cache.clear();
    }
}

export const thumbnailManager = new ThumbnailManager();
