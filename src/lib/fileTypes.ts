export type FileCategory =
    | "directory"
    | "image"
    | "audio"
    | "video"
    | "markdown"
    | "code"
    | "text"
    | "archive"
    | "binary";

export const TEXT_PREVIEW_LIMIT = 5 * 1024 * 1024; // 5 MB
export const TEXT_HEAD_LIMIT = 512 * 1024; // 512 KB
export const IMAGE_THUMB_LIMIT = 8 * 1024 * 1024; // 8 MB for auto grid thumbnail
export const IMAGE_PREVIEW_LIMIT = 50 * 1024 * 1024; // 50 MB default image preview cap
export const MEDIA_PREVIEW_LIMIT = 150 * 1024 * 1024; // 150 MB default audio/video cap

const IMAGE_EXTS: Record<string, string> = {
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    gif: "image/gif",
    webp: "image/webp",
    svg: "image/svg+xml",
    bmp: "image/bmp",
    ico: "image/x-icon",
    avif: "image/avif",
};

const AUDIO_EXTS: Record<string, string> = {
    mp3: "audio/mpeg",
    wav: "audio/wav",
    ogg: "audio/ogg",
    oga: "audio/ogg",
    flac: "audio/flac",
    m4a: "audio/mp4",
    aac: "audio/aac",
    opus: "audio/opus",
    weba: "audio/webm",
};

const VIDEO_EXTS: Record<string, string> = {
    mp4: "video/mp4",
    m4v: "video/mp4",
    webm: "video/webm",
    ogv: "video/ogg",
    mov: "video/quicktime",
    mkv: "video/x-matroska",
};

const MARKDOWN_EXTS = new Set(["md", "markdown", "mdown", "mkd", "mdx"]);

const ARCHIVE_EXTS = new Set([
    "zip",
    "tar",
    "gz",
    "tgz",
    "bz2",
    "tbz2",
    "xz",
    "txz",
    "zst",
    "7z",
    "rar",
    "deb",
    "rpm",
]);

const CODE_LANG_MAP: Record<string, string> = {
    js: "javascript",
    mjs: "javascript",
    cjs: "javascript",
    jsx: "javascript",
    ts: "typescript",
    mts: "typescript",
    cts: "typescript",
    tsx: "typescript",
    py: "python",
    pyw: "python",
    sh: "bash",
    bash: "bash",
    zsh: "bash",
    fish: "bash",
    c: "c",
    h: "c",
    cpp: "cpp",
    cc: "cpp",
    cxx: "cpp",
    hpp: "cpp",
    hh: "cpp",
    cs: "csharp",
    java: "java",
    kt: "kotlin",
    kts: "kotlin",
    go: "go",
    rs: "rust",
    rb: "ruby",
    php: "php",
    pl: "perl",
    pm: "perl",
    lua: "lua",
    r: "r",
    swift: "swift",
    sql: "sql",
    html: "xml",
    htm: "xml",
    xhtml: "xml",
    xml: "xml",
    xsl: "xml",
    plist: "xml",
    css: "css",
    scss: "scss",
    less: "less",
    json: "json",
    jsonc: "json",
    yaml: "yaml",
    yml: "yaml",
    toml: "ini",
    ini: "ini",
    cfg: "ini",
    conf: "ini",
    service: "ini",
    socket: "ini",
    timer: "ini",
    mount: "ini",
    target: "ini",
    env: "bash",
    dockerfile: "dockerfile",
    makefile: "makefile",
    mk: "makefile",
    diff: "diff",
    patch: "diff",
    nginx: "nginx",
    apacheconf: "apache",
    graphql: "graphql",
    gql: "graphql",
    vim: "vim",
    vue: "xml",
    svelte: "xml",
};

const TEXT_EXTS = new Set([
    "txt",
    "log",
    "csv",
    "tsv",
    "gitignore",
    "gitattributes",
    "gitmodules",
    "dockerignore",
    "editorconfig",
    "npmrc",
    "nvmrc",
    "bashrc",
    "zshrc",
    "profile",
    "hosts",
    "fstab",
    "passwd",
    "group",
    "crontab",
    "license",
    "readme",
    "changelog",
    "authors",
    "todo",
    "list",
    "sources",
    "rules",
    "control",
    "install",
    "copyright",
    "pem",
    "crt",
    "pub",
    "key",
]);

const SPECIAL_FILENAMES: Record<string, { category: FileCategory; lang?: string }> = {
    dockerfile: { category: "code", lang: "dockerfile" },
    makefile: { category: "code", lang: "makefile" },
    gnumakefile: { category: "code", lang: "makefile" },
    cmakelists: { category: "code", lang: "cmake" },
    vagrantfile: { category: "code", lang: "ruby" },
    gemfile: { category: "code", lang: "ruby" },
    rakefile: { category: "code", lang: "ruby" },
    nginx: { category: "code", lang: "nginx" },
    caddyfile: { category: "text" },
    readme: { category: "text" },
    license: { category: "text" },
    copying: { category: "text" },
    changelog: { category: "text" },
    hosts: { category: "text" },
    fstab: { category: "text" },
    resolv: { category: "text" },
    ".bashrc": { category: "code", lang: "bash" },
    ".zshrc": { category: "code", lang: "bash" },
    ".profile": { category: "code", lang: "bash" },
    ".bash_profile": { category: "code", lang: "bash" },
    ".bash_aliases": { category: "code", lang: "bash" },
    ".env": { category: "code", lang: "bash" },
    ".gitignore": { category: "text" },
    ".dockerignore": { category: "text" },
    ".editorconfig": { category: "code", lang: "ini" },
    ".npmrc": { category: "code", lang: "ini" },
};

const KNOWN_BINARY_EXTS = new Set([
    "exe", "dll", "so", "dylib", "bin", "o", "a", "pyc", "pyo", "class",
    "wasm", "pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "odt",
    "ods", "odp", "sqlite", "sqlite3", "db", "ttf", "otf", "woff", "woff2",
    "eot", "iso", "img", "dmg", "qcow2", "vmdk", "AppImage",
]);

export function getExtension(filename: string): string {
    const lower = filename.toLowerCase();
    if (lower.endsWith(".tar.gz")) return "tgz";
    if (lower.endsWith(".tar.bz2")) return "tbz2";
    if (lower.endsWith(".tar.xz")) return "txz";
    if (lower.endsWith(".tar.zst")) return "zst";
    const lastDot = lower.lastIndexOf(".");
    if (lastDot <= 0 || lastDot === lower.length - 1) return "";
    return lower.slice(lastDot + 1);
}

export function classifyFile(name: string, isDir: boolean): FileCategory {
    if (isDir) return "directory";
    const lower = name.toLowerCase();
    const special = SPECIAL_FILENAMES[lower];
    if (special) return special.category;

    const ext = getExtension(name);
    if (!ext) {
        // Extensionless files on Linux are very often text/scripts/configs;
        // treat as text unless explicitly binary when inspecting content.
        return "text";
    }
    if (IMAGE_EXTS[ext]) return "image";
    if (AUDIO_EXTS[ext]) return "audio";
    if (VIDEO_EXTS[ext]) return "video";
    if (MARKDOWN_EXTS.has(ext)) return "markdown";
    if (CODE_LANG_MAP[ext]) return "code";
    if (ARCHIVE_EXTS.has(ext)) return "archive";
    if (TEXT_EXTS.has(ext)) return "text";
    if (KNOWN_BINARY_EXTS.has(ext)) return "binary";
    return "text";
}

export function getHighlightLanguage(name: string): string | undefined {
    const lower = name.toLowerCase();
    if (SPECIAL_FILENAMES[lower]?.lang) {
        return SPECIAL_FILENAMES[lower].lang;
    }
    const ext = getExtension(name);
    return CODE_LANG_MAP[ext];
}

export function getMimeType(name: string): string {
    const ext = getExtension(name);
    if (IMAGE_EXTS[ext]) return IMAGE_EXTS[ext];
    if (AUDIO_EXTS[ext]) return AUDIO_EXTS[ext];
    if (VIDEO_EXTS[ext]) return VIDEO_EXTS[ext];
    return "application/octet-stream";
}

export function isExtractableArchive(name: string): boolean {
    const lower = name.toLowerCase();
    return (
        lower.endsWith(".zip") ||
        lower.endsWith(".tar") ||
        lower.endsWith(".tar.gz") ||
        lower.endsWith(".tgz") ||
        lower.endsWith(".tar.bz2") ||
        lower.endsWith(".tbz2") ||
        lower.endsWith(".tar.xz") ||
        lower.endsWith(".txz") ||
        lower.endsWith(".gz")
    );
}

export function isTextEditable(category: FileCategory): boolean {
    return category === "text" || category === "code" || category === "markdown";
}

export function formatBytes(bytes: number): string {
    if (bytes < 0 || !Number.isFinite(bytes)) return "-";
    if (bytes === 0) return "0 B";
    const units = ["B", "KB", "MB", "GB", "TB"];
    const exp = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
    const val = bytes / Math.pow(1024, exp);
    return `${val < 10 && exp > 0 ? val.toFixed(1) : Math.round(val)} ${units[exp]}`;
}

export function formatDate(epochSeconds: number): string {
    if (!epochSeconds) return "-";
    const d = new Date(epochSeconds * 1000);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatModeString(mode: number, isDir: boolean, isSymlink: boolean): string {
    const prefix = isSymlink ? "l" : isDir ? "d" : "-";
    const bits = [
        mode & 0o400 ? "r" : "-",
        mode & 0o200 ? "w" : "-",
        mode & 0o100 ? (mode & 0o4000 ? "s" : "x") : (mode & 0o4000 ? "S" : "-"),
        mode & 0o040 ? "r" : "-",
        mode & 0o020 ? "w" : "-",
        mode & 0o010 ? (mode & 0o2000 ? "s" : "x") : (mode & 0o2000 ? "S" : "-"),
        mode & 0o004 ? "r" : "-",
        mode & 0o002 ? "w" : "-",
        mode & 0o001 ? (mode & 0o1000 ? "t" : "x") : (mode & 0o1000 ? "T" : "-"),
    ];
    return prefix + bits.join("");
}

export function formatOctalMode(mode: number): string {
    return (mode & 0o7777).toString(8).padStart(4, "0");
}

/** Heuristic check whether decoded bytes look like binary data (contains NUL bytes). */
export function looksLikeBinary(bytes: Uint8Array): boolean {
    const len = Math.min(bytes.length, 8192);
    let nonPrintable = 0;
    for (let i = 0; i < len; i++) {
        const b = bytes[i];
        if (b === 0) return true;
        if (b < 7 || (b > 13 && b < 32 && b !== 27)) {
            nonPrintable++;
        }
    }
    return len > 0 && nonPrintable / len > 0.3;
}
