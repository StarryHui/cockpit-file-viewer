import { readFileAsBlobUrl } from "./cockpit";
import { IMAGE_THUMB_LIMIT } from "./fileTypes";

const MAX_CONCURRENT = 3;
const MAX_CACHE_SIZE = 120;

interface QueueItem {
    key: string;
    filePath: string;
    fileName: string;
    resolve: (url: string | null) => void;
}

/**
 * Concurrency-limited, LRU-cached image thumbnail loader for Grid View.
 * Automatically revokes Blob URLs on eviction or directory clear to keep memory low.
 */
class ThumbnailManager {
    private cache = new Map<string, string>();
    private inflight = new Map<string, Promise<string | null>>();
    private queue: QueueItem[] = [];
    private activeCount = 0;

    getCached(key: string): string | undefined {
        const url = this.cache.get(key);
        if (url) {
            // Touch for LRU order
            this.cache.delete(key);
            this.cache.set(key, url);
        }
        return url;
    }

    load(filePath: string, fileName: string, size: number, mtime: number): Promise<string | null> {
        if (size <= 0 || size > IMAGE_THUMB_LIMIT) {
            return Promise.resolve(null);
        }
        const key = `${filePath}:${size}:${mtime}`;
        const cached = this.getCached(key);
        if (cached) return Promise.resolve(cached);

        const existing = this.inflight.get(key);
        if (existing) return existing;

        const promise = new Promise<string | null>((resolve) => {
            this.queue.push({ key, filePath, fileName, resolve });
            this.drain();
        });

        this.inflight.set(key, promise);
        return promise;
    }

    private drain(): void {
        while (this.activeCount < MAX_CONCURRENT && this.queue.length > 0) {
            const item = this.queue.shift()!;
            this.activeCount++;
            readFileAsBlobUrl(item.filePath, item.fileName, { maxBytes: IMAGE_THUMB_LIMIT })
                .then(({ url }) => {
                    this.putCache(item.key, url);
                    item.resolve(url);
                })
                .catch(() => {
                    item.resolve(null);
                })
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
