import { classifyFile, FileCategory, getMimeType, looksLikeBinary } from "./fileTypes";

export interface CockpitUser {
    id: number;
    name: string;
    full_name: string;
    groups: string[];
    home: string;
    shell: string;
}

export interface CockpitChannel {
    send(data: string | Uint8Array): void;
    control(options: Record<string, unknown>): void;
    close(problem?: string): void;
    addEventListener(type: "message", listener: (event: Event, data: Uint8Array | string) => void): void;
    addEventListener(type: "close", listener: (event: Event, options: { problem?: string; message?: string }) => void): void;
    addEventListener(type: "ready", listener: () => void): void;
}

export interface CockpitPermission {
    allowed: boolean | null;
    addEventListener(type: "changed", listener: () => void): void;
    removeEventListener(type: "changed", listener: () => void): void;
    close(): void;
}

interface CockpitSpawnPromise extends Promise<string> {
    input(data: string | Uint8Array, stream?: boolean): CockpitSpawnPromise;
    close(problem?: string): void;
}

interface CockpitAPI {
    language?: string;
    gettext(text: string): string;
    gettext(context: string, text: string): string;
    ngettext(singular: string, plural: string, count: number): string;
    format(template: string, ...args: Array<string | number>): string;
    user(): Promise<CockpitUser>;
    permission(options: { admin?: boolean }): CockpitPermission;
    spawn(
        args: string[],
        options?: {
            superuser?: "try" | "require" | null;
            err?: "message" | "out" | "ignore";
            directory?: string;
            binary?: boolean;
        }
    ): CockpitSpawnPromise;
    channel(options: Record<string, unknown>): CockpitChannel;
    file(
        path: string,
        options?: {
            superuser?: "try" | "require" | null;
            binary?: boolean;
            max_read_size?: number;
        }
    ): {
        read(): Promise<string | Uint8Array | null>;
        replace(content: string | Uint8Array): Promise<string>;
        close(): void;
    };
    location: {
        path: string[];
        options: Record<string, string>;
        go(path: string | string[], options?: Record<string, string>): void;
        replace(path: string | string[], options?: Record<string, string>): void;
    };
    addEventListener(type: "locationchanged", listener: () => void): void;
    removeEventListener(type: "locationchanged", listener: () => void): void;
}

declare global {
    interface Window {
        cockpit?: CockpitAPI;
    }
}

export interface FileEntry {
    name: string;
    path: string;
    isDir: boolean;
    isSymlink: boolean;
    linkTarget: string | null;
    brokenSymlink: boolean;
    size: number;
    mtime: number;
    mode: number;
    uid: number;
    gid: number;
    owner: string;
    group: string;
    category: FileCategory;
}

export interface DirectoryListing {
    path: string;
    parent: string | null;
    entries: FileEntry[];
}

function getCockpit(): CockpitAPI {
    if (!window.cockpit) {
        throw new Error("Cockpit bridge API (window.cockpit) is unavailable.");
    }
    return window.cockpit;
}

export function formatCockpitError(err: unknown): string {
    if (!err) return "Unknown error";
    if (typeof err === "string") return err;
    if (typeof err === "object") {
        const obj = err as { message?: string; problem?: string; exit_status?: number };
        if (obj.message && obj.message.trim()) return obj.message.trim();
        if (obj.problem) return obj.problem;
    }
    return String(err);
}

export function joinPath(base: string, name: string): string {
    if (!base || base === "/") return `/${name.replace(/^\/+/, "")}`;
    return `${base.replace(/\/+$/, "")}/${name.replace(/^\/+/, "")}`;
}

export function dirname(p: string): string {
    const clean = p.replace(/\/+$/, "");
    if (!clean || clean === "/") return "/";
    const idx = clean.lastIndexOf("/");
    return idx <= 0 ? "/" : clean.slice(0, idx);
}

export async function getUserInfo(): Promise<CockpitUser> {
    return getCockpit().user();
}

export function watchAdminPermission(onChange: (allowed: boolean) => void): () => void {
    const perm = getCockpit().permission({ admin: true });
    const handler = () => onChange(Boolean(perm.allowed));
    perm.addEventListener("changed", handler);
    if (perm.allowed !== null) {
        onChange(Boolean(perm.allowed));
    }
    return () => {
        perm.removeEventListener("changed", handler);
        perm.close();
    };
}

const LIST_DIR_SCRIPT = `
import os, sys, json, stat, pwd, grp

target = sys.argv[1]
if not os.path.exists(target):
    sys.stderr.write(f"Path does not exist: {target}\\n")
    sys.exit(2)
if not os.path.isdir(target):
    sys.stderr.write(f"Not a directory: {target}\\n")
    sys.exit(2)

abs_path = os.path.abspath(target)
parent = os.path.dirname(abs_path) if abs_path != "/" else None

uid_cache = {}
gid_cache = {}

def get_user(uid):
    if uid not in uid_cache:
        try:
            uid_cache[uid] = pwd.getpwuid(uid).pw_name
        except KeyError:
            uid_cache[uid] = str(uid)
    return uid_cache[uid]

def get_group(gid):
    if gid not in gid_cache:
        try:
            gid_cache[gid] = grp.getgrgid(gid).gr_name
        except KeyError:
            gid_cache[gid] = str(gid)
    return gid_cache[gid]

entries = []
with os.scandir(abs_path) as it:
    for entry in it:
        try:
            lst = entry.stat(follow_symlinks=False)
            is_symlink = stat.S_ISLNK(lst.st_mode)
            link_target = None
            broken = False
            st = lst
            if is_symlink:
                try:
                    link_target = os.readlink(entry.path)
                except OSError:
                    link_target = ""
                try:
                    st = entry.stat(follow_symlinks=True)
                except OSError:
                    broken = True
            is_dir = False if broken else stat.S_ISDIR(st.st_mode)
            entries.append({
                "name": entry.name,
                "path": os.path.join(abs_path, entry.name),
                "isDir": is_dir,
                "isSymlink": is_symlink,
                "linkTarget": link_target,
                "brokenSymlink": broken,
                "size": 0 if is_dir else st.st_size,
                "mtime": int(st.st_mtime),
                "mode": stat.S_IMODE(st.st_mode),
                "uid": st.st_uid,
                "gid": st.st_gid,
                "owner": get_user(st.st_uid),
                "group": get_group(st.st_gid),
            })
        except OSError:
            continue

print(json.dumps({"path": abs_path, "parent": parent, "entries": entries}, ensure_ascii=False))
`;

export async function listDirectory(dirPath: string): Promise<DirectoryListing> {
    const out = await getCockpit().spawn(["python3", "-c", LIST_DIR_SCRIPT, dirPath], {
        superuser: "try",
        err: "message",
    });
    const parsed = JSON.parse(out) as {
        path: string;
        parent: string | null;
        entries: Array<Omit<FileEntry, "category">>;
    };
    return {
        path: parsed.path,
        parent: parsed.parent,
        entries: parsed.entries.map((e) => ({
            ...e,
            category: classifyFile(e.name, e.isDir),
        })),
    };
}

/**
 * Streams a file via Cockpit's native binary `fsread1` channel as zero-copy chunks.
 */
function streamBinaryChunks(
    filePath: string,
    options: {
        maxBytes?: number;
        onProgress?: (loaded: number) => void;
        signal?: AbortSignal;
    } = {}
): Promise<{ chunks: Uint8Array[]; totalLength: number }> {
    return new Promise((resolve, reject) => {
        const cockpit = getCockpit();
        const ch = cockpit.channel({
            payload: "fsread1",
            path: filePath,
            binary: true,
            superuser: "try",
            ...(options.maxBytes ? { max_read_size: options.maxBytes } : {}),
        });

        const chunks: Uint8Array[] = [];
        let totalLength = 0;
        let settled = false;

        const onAbort = () => {
            if (!settled) {
                settled = true;
                chunks.length = 0;
                ch.close("cancelled");
                reject(new DOMException("Aborted", "AbortError"));
            }
        };

        if (options.signal) {
            if (options.signal.aborted) {
                onAbort();
                return;
            }
            options.signal.addEventListener("abort", onAbort, { once: true });
        }

        ch.addEventListener("message", (_ev, data) => {
            const bytes = data instanceof Uint8Array ? data : new TextEncoder().encode(String(data));
            chunks.push(bytes);
            totalLength += bytes.byteLength;
            options.onProgress?.(totalLength);
        });

        ch.addEventListener("close", (_ev, opts) => {
            options.signal?.removeEventListener("abort", onAbort);
            if (settled) return;
            settled = true;
            if (opts.problem) {
                chunks.length = 0;
                reject(new Error(opts.message || opts.problem));
                return;
            }
            resolve({ chunks, totalLength });
        });
    });
}

/**
 * Streams a file directly into a Blob without allocating a duplicate merged Uint8Array.
 * Cuts peak browser memory roughly in half for large media previews and downloads.
 */
export async function readBinaryBlob(
    filePath: string,
    mimeType: string,
    options: {
        maxBytes?: number;
        onProgress?: (loaded: number) => void;
        signal?: AbortSignal;
    } = {}
): Promise<{ blob: Blob; size: number }> {
    const { chunks, totalLength } = await streamBinaryChunks(filePath, options);
    const blob = new Blob(chunks as BlobPart[], { type: mimeType });
    chunks.length = 0;
    return { blob, size: totalLength };
}

/**
 * Streams a file via Cockpit's native binary `fsread1` channel into a single Uint8Array.
 * Only used for small bounded buffers (e.g. text preview <= 5 MB).
 */
export async function readBinaryFile(
    filePath: string,
    options: {
        maxBytes?: number;
        onProgress?: (loaded: number) => void;
        signal?: AbortSignal;
    } = {}
): Promise<Uint8Array> {
    const { chunks, totalLength } = await streamBinaryChunks(filePath, options);
    if (chunks.length === 1) return chunks[0];
    const merged = new Uint8Array(totalLength);
    let offset = 0;
    for (const c of chunks) {
        merged.set(c, offset);
        offset += c.byteLength;
    }
    chunks.length = 0;
    return merged;
}

export async function readFileAsBlobUrl(
    filePath: string,
    fileName: string,
    options: {
        maxBytes?: number;
        onProgress?: (loaded: number) => void;
        signal?: AbortSignal;
    } = {}
): Promise<{ url: string; size: number; mimeType: string }> {
    const mimeType = getMimeType(fileName);
    const { blob, size } = await readBinaryBlob(filePath, mimeType, options);
    return {
        url: URL.createObjectURL(blob),
        size,
        mimeType,
    };
}

let pillowCheckPromise: Promise<boolean> | null = null;

/** Checks once per session whether Python Pillow is installed on the host for server-side thumbnails. */
export function hasServerPillow(): Promise<boolean> {
    if (!pillowCheckPromise) {
        pillowCheckPromise = getCockpit()
            .spawn(["python3", "-c", "import PIL.Image"], { superuser: "try", err: "ignore" })
            .then(() => true)
            .catch(() => false);
    }
    return pillowCheckPromise;
}

const SERVER_THUMB_SCRIPT = `
import sys, io
from PIL import Image, ImageOps

path = sys.argv[1]
max_dim = int(sys.argv[2])
with Image.open(path) as img:
    img = ImageOps.exif_transpose(img)
    img.thumbnail((max_dim, max_dim))
    buf = io.BytesIO()
    if img.mode not in ("RGB", "RGBA"):
        img = img.convert("RGB")
    try:
        img.save(buf, format="WEBP", quality=80)
    except Exception:
        if img.mode == "RGBA":
            bg = Image.new("RGB", img.size, (255, 255, 255))
            bg.paste(img, mask=img.split()[3])
            img = bg
        buf = io.BytesIO()
        img.save(buf, format="JPEG", quality=80)
    sys.stdout.buffer.write(buf.getvalue())
`;

export function readServerThumbnailBlob(
    filePath: string,
    maxDim = 320,
    signal?: AbortSignal
): Promise<Blob> {
    return spawnBinaryBlob(
        ["python3", "-c", SERVER_THUMB_SCRIPT, filePath, String(maxDim)],
        "image/webp",
        signal
    );
}

export async function readTextFile(
    filePath: string,
    maxBytes: number,
    signal?: AbortSignal
): Promise<{ content: string; isBinary: boolean }> {
    const bytes = await readBinaryFile(filePath, { maxBytes, signal });
    if (looksLikeBinary(bytes)) {
        return { content: "", isBinary: true };
    }
    const decoder = new TextDecoder("utf-8", { fatal: false });
    return { content: decoder.decode(bytes), isBinary: false };
}

const READ_HEAD_SCRIPT = `
import sys, base64
path = sys.argv[1]
limit = int(sys.argv[2])
with open(path, "rb") as f:
    data = f.read(limit)
sys.stdout.write(base64.b64encode(data).decode("ascii"))
`;

export async function readTextHead(
    filePath: string,
    maxBytes: number
): Promise<{ content: string; isBinary: boolean }> {
    const b64 = await getCockpit().spawn(["python3", "-c", READ_HEAD_SCRIPT, filePath, String(maxBytes)], {
        superuser: "try",
        err: "message",
    });
    const rawStr = atob(b64);
    const bytes = new Uint8Array(rawStr.length);
    for (let i = 0; i < rawStr.length; i++) {
        bytes[i] = rawStr.charCodeAt(i);
    }
    if (looksLikeBinary(bytes)) {
        return { content: "", isBinary: true };
    }
    return { content: new TextDecoder("utf-8", { fatal: false }).decode(bytes), isBinary: false };
}

export async function writeTextFile(filePath: string, content: string): Promise<void> {
    const bytes = new TextEncoder().encode(content);
    await writeBinaryFile(filePath, bytes);
}

/**
 * Streams a binary file using Cockpit's native `fsreplace1` channel in 256 KB chunks.
 */
export function writeBinaryFile(
    filePath: string,
    data: Uint8Array | Blob,
    onProgress?: (loaded: number, total: number) => void
): Promise<void> {
    return new Promise((resolve, reject) => {
        const cockpit = getCockpit();
        const ch = cockpit.channel({
            payload: "fsreplace1",
            path: filePath,
            binary: true,
            superuser: "try",
        });

        let settled = false;
        ch.addEventListener("close", (_ev, opts) => {
            if (settled) return;
            settled = true;
            if (opts.problem) {
                reject(new Error(opts.message || opts.problem));
            } else {
                resolve();
            }
        });

        const CHUNK_SIZE = 256 * 1024;

        (async () => {
            try {
                if (data instanceof Uint8Array) {
                    const total = data.byteLength;
                    if (total === 0) {
                        ch.send(new Uint8Array(0));
                        onProgress?.(0, 0);
                    } else {
                        for (let offset = 0; offset < total; offset += CHUNK_SIZE) {
                            if (settled) return;
                            const end = Math.min(offset + CHUNK_SIZE, total);
                            ch.send(data.subarray(offset, end));
                            onProgress?.(end, total);
                            // Yield to event loop so UI progress updates smoothly
                            if (offset + CHUNK_SIZE < total) {
                                await new Promise((r) => setTimeout(r, 0));
                            }
                        }
                    }
                } else {
                    const total = data.size;
                    if (total === 0) {
                        ch.send(new Uint8Array(0));
                        onProgress?.(0, 0);
                    } else {
                        for (let offset = 0; offset < total; offset += CHUNK_SIZE) {
                            if (settled) return;
                            const end = Math.min(offset + CHUNK_SIZE, total);
                            const buf = await data.slice(offset, end).arrayBuffer();
                            ch.send(new Uint8Array(buf));
                            onProgress?.(end, total);
                        }
                    }
                }
                if (!settled) {
                    ch.control({ command: "done" });
                }
            } catch (err) {
                if (!settled) {
                    settled = true;
                    ch.close("internal-error");
                    reject(err);
                }
            }
        })();
    });
}

export function triggerBrowserDownload(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export async function downloadSingleFile(filePath: string, fileName: string): Promise<void> {
    const { blob } = await readBinaryBlob(filePath, getMimeType(fileName));
    triggerBrowserDownload(blob, fileName);
}

const STREAM_ZIP_SCRIPT = `
import os, sys, zipfile

base_dir = sys.argv[1]
names = sys.argv[2:]
out = sys.stdout.buffer

with zipfile.ZipFile(out, "w", compression=zipfile.ZIP_DEFLATED) as zf:
    for name in names:
        full = os.path.join(base_dir, name)
        if os.path.isdir(full) and not os.path.islink(full):
            for root, dirs, files in os.walk(full):
                rel_root = os.path.relpath(root, base_dir)
                if not dirs and not files:
                    zf.writestr(rel_root + "/", b"")
                for fn in files:
                    fp = os.path.join(root, fn)
                    if os.path.isfile(fp) and not os.path.islink(fp):
                        zf.write(fp, os.path.relpath(fp, base_dir))
        elif os.path.exists(full):
            zf.write(full, name)
`;

function spawnBinaryBlob(args: string[], mimeType: string, signal?: AbortSignal): Promise<Blob> {
    return new Promise((resolve, reject) => {
        const cockpit = getCockpit();
        const ch = cockpit.channel({
            payload: "stream",
            spawn: args,
            binary: true,
            superuser: "try",
            err: "message",
        });
        const chunks: Uint8Array[] = [];
        let settled = false;

        const onAbort = () => {
            if (!settled) {
                settled = true;
                chunks.length = 0;
                ch.close("cancelled");
                reject(new DOMException("Aborted", "AbortError"));
            }
        };

        if (signal) {
            if (signal.aborted) {
                onAbort();
                return;
            }
            signal.addEventListener("abort", onAbort, { once: true });
        }

        ch.addEventListener("message", (_ev, data) => {
            const bytes = data instanceof Uint8Array ? data : new TextEncoder().encode(String(data));
            chunks.push(bytes);
        });

        ch.addEventListener("close", (_ev, opts) => {
            signal?.removeEventListener("abort", onAbort);
            if (settled) return;
            settled = true;
            if (opts.problem) {
                chunks.length = 0;
                reject(new Error(opts.message || opts.problem));
                return;
            }
            const blob = new Blob(chunks as BlobPart[], { type: mimeType });
            chunks.length = 0;
            resolve(blob);
        });
    });
}

export async function downloadAsArchive(
    baseDir: string,
    names: string[],
    format: "tar.gz" | "zip",
    archiveFilename: string
): Promise<void> {
    const args =
        format === "tar.gz"
            ? ["tar", "-czf", "-", "-C", baseDir, "--", ...names]
            : ["python3", "-c", STREAM_ZIP_SCRIPT, baseDir, ...names];
    const mime = format === "tar.gz" ? "application/gzip" : "application/zip";
    const blob = await spawnBinaryBlob(args, mime);
    triggerBrowserDownload(blob, archiveFilename);
}

export async function createDirectory(dirPath: string): Promise<void> {
    await getCockpit().spawn(["mkdir", "-p", "--", dirPath], {
        superuser: "try",
        err: "message",
    });
}

export async function createEmptyFile(filePath: string): Promise<void> {
    await getCockpit().spawn(["touch", "--", filePath], {
        superuser: "try",
        err: "message",
    });
}

export async function renameEntry(oldPath: string, newPath: string): Promise<void> {
    await getCockpit().spawn(["mv", "-n", "--", oldPath, newPath], {
        superuser: "try",
        err: "message",
    });
}

export async function deleteEntries(paths: string[]): Promise<void> {
    if (paths.length === 0) return;
    await getCockpit().spawn(["rm", "-rf", "--", ...paths], {
        superuser: "try",
        err: "message",
    });
}

export async function copyEntries(paths: string[], targetDir: string): Promise<void> {
    if (paths.length === 0) return;
    await getCockpit().spawn(["cp", "-a", "--", ...paths, targetDir], {
        superuser: "try",
        err: "message",
    });
}

export async function moveEntries(paths: string[], targetDir: string): Promise<void> {
    if (paths.length === 0) return;
    await getCockpit().spawn(["mv", "--", ...paths, targetDir], {
        superuser: "try",
        err: "message",
    });
}

export async function changePermissions(
    paths: string[],
    octalMode: string,
    owner: string,
    group: string,
    recursive: boolean
): Promise<void> {
    if (paths.length === 0) return;
    const cleanedMode = octalMode.trim();
    if (cleanedMode) {
        if (!/^[0-7]{3,4}$/.test(cleanedMode)) {
            throw new Error(`Invalid octal mode: ${cleanedMode}`);
        }
        const chmodArgs = ["chmod", ...(recursive ? ["-R"] : []), cleanedMode, "--", ...paths];
        await getCockpit().spawn(chmodArgs, { superuser: "try", err: "message" });
    }
    const o = owner.trim();
    const g = group.trim();
    if (o || g) {
        const spec = o && g ? `${o}:${g}` : o ? o : `:${g}`;
        const chownArgs = ["chown", ...(recursive ? ["-R"] : []), spec, "--", ...paths];
        await getCockpit().spawn(chownArgs, { superuser: "try", err: "message" });
    }
}

const CREATE_ARCHIVE_SCRIPT = `
import os, sys, zipfile, tarfile

fmt = sys.argv[1]
base_dir = sys.argv[2]
out_path = sys.argv[3]
names = sys.argv[4:]

if fmt == "zip":
    with zipfile.ZipFile(out_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for name in names:
            full = os.path.join(base_dir, name)
            if os.path.isdir(full) and not os.path.islink(full):
                for root, dirs, files in os.walk(full):
                    rel_root = os.path.relpath(root, base_dir)
                    if not dirs and not files:
                        zf.writestr(rel_root + "/", b"")
                    for fn in files:
                        fp = os.path.join(root, fn)
                        if os.path.isfile(fp) and not os.path.islink(fp):
                            zf.write(fp, os.path.relpath(fp, base_dir))
            elif os.path.exists(full):
                zf.write(full, name)
elif fmt == "tar.gz":
    with tarfile.open(out_path, "w:gz") as tf:
        for name in names:
            tf.add(os.path.join(base_dir, name), arcname=name)
elif fmt == "tar":
    with tarfile.open(out_path, "w") as tf:
        for name in names:
            tf.add(os.path.join(base_dir, name), arcname=name)
else:
    sys.stderr.write(f"Unsupported archive format: {fmt}\\n")
    sys.exit(1)
`;

export async function compressEntries(
    baseDir: string,
    names: string[],
    outputFilename: string,
    format: "tar.gz" | "zip" | "tar"
): Promise<void> {
    const outPath = outputFilename.startsWith("/") ? outputFilename : joinPath(baseDir, outputFilename);
    await getCockpit().spawn(
        ["python3", "-c", CREATE_ARCHIVE_SCRIPT, format, baseDir, outPath, ...names],
        { superuser: "try", err: "message" }
    );
}

const EXTRACT_ARCHIVE_SCRIPT = `
import os, sys, zipfile, tarfile, gzip, shutil

archive_path = sys.argv[1]
dest_dir = sys.argv[2]
os.makedirs(dest_dir, exist_ok=True)
dest_real = os.path.realpath(dest_dir)
lower = archive_path.lower()

def safe_check(target_path):
    real = os.path.realpath(target_path)
    if real != dest_real and not real.startswith(dest_real + os.sep):
        raise ValueError(f"Unsafe archive entry path: {target_path}")

if lower.endswith(".zip"):
    with zipfile.ZipFile(archive_path, "r") as zf:
        for info in zf.infolist():
            safe_check(os.path.join(dest_real, info.filename))
        zf.extractall(dest_real)
elif lower.endswith((".tar", ".tar.gz", ".tgz", ".tar.bz2", ".tbz2", ".tar.xz", ".txz")):
    with tarfile.open(archive_path, "r:*") as tf:
        for member in tf.getmembers():
            safe_check(os.path.join(dest_real, member.name))
        if hasattr(tarfile, "data_filter"):
            tf.extractall(dest_real, filter="data")
        else:
            tf.extractall(dest_real)
elif lower.endswith(".gz"):
    out_name = os.path.basename(archive_path)[:-3] or "extracted"
    out_path = os.path.join(dest_real, out_name)
    with gzip.open(archive_path, "rb") as f_in, open(out_path, "wb") as f_out:
        shutil.copyfileobj(f_in, f_out)
else:
    sys.stderr.write("Unsupported archive format\\n")
    sys.exit(1)
`;

export async function extractArchive(archivePath: string, destDir: string): Promise<void> {
    await getCockpit().spawn(
        ["python3", "-c", EXTRACT_ARCHIVE_SCRIPT, archivePath, destDir],
        { superuser: "try", err: "message" }
    );
}
