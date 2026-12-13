#!/usr/bin/env node

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.resolve(__dirname, "..", "dist");

const args = process.argv.slice(2);
const command = args[0] || "help";

function getTargetDir() {
    const dirIdx = args.indexOf("--dir");
    if (dirIdx !== -1 && args[dirIdx + 1]) {
        return path.resolve(args[dirIdx + 1]);
    }
    if (args.includes("--user")) {
        return path.join(os.homedir(), ".local", "share", "cockpit", "file-viewer");
    }
    return "/usr/local/share/cockpit/file-viewer";
}

function printHelp() {
    console.log(`cockpit-file-viewer - Cockpit File Viewer plugin installer

Usage:
  cockpit-file-viewer install [--user | --dir <path>]
  cockpit-file-viewer uninstall [--user | --dir <path>]

Options:
  --user         Install/uninstall for current user (~/.local/share/cockpit/file-viewer)
  --dir <path>   Custom target directory (default: /usr/local/share/cockpit/file-viewer)
`);
}

function copyDir(src, dest) {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
        const s = path.join(src, entry.name);
        const d = path.join(dest, entry.name);
        if (entry.isDirectory()) {
            copyDir(s, d);
        } else {
            fs.copyFileSync(s, d);
        }
    }
}

if (command === "install") {
    if (!fs.existsSync(distDir)) {
        console.error(`Error: dist directory not found at ${distDir}. Run "npm run build:prod" first.`);
        process.exit(1);
    }
    const target = getTargetDir();
    try {
        fs.rmSync(target, { recursive: true, force: true });
        copyDir(distDir, target);
        console.log(`Installed cockpit-file-viewer to ${target}`);
        console.log("Refresh your Cockpit web console to see 'File Viewer' (文件浏览) in the sidebar.");
    } catch (err) {
        console.error(`Failed to install to ${target}: ${err.message}`);
        console.error("Tip: Use sudo for system-wide install, or pass --user for per-user install.");
        process.exit(1);
    }
} else if (command === "uninstall") {
    const target = getTargetDir();
    try {
        fs.rmSync(target, { recursive: true, force: true });
        console.log(`Removed cockpit-file-viewer from ${target}`);
    } catch (err) {
        console.error(`Failed to remove ${target}: ${err.message}`);
        process.exit(1);
    }
} else {
    printHelp();
}
