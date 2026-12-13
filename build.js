#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import esbuild from "esbuild";
import { sassPlugin } from "esbuild-sass-plugin";
import { compilePoDirectory } from "./scripts/po2js.js";

const production = process.argv.includes("--production") || process.env.NODE_ENV === "production";
const watch = process.argv.includes("--watch");
const outdir = path.resolve("dist");
const poDir = path.resolve("po");

function copyStaticAndTranslations() {
    fs.mkdirSync(outdir, { recursive: true });
    for (const file of ["index.html", "manifest.json"]) {
        const src = path.resolve("src", file);
        if (fs.existsSync(src)) {
            fs.copyFileSync(src, path.join(outdir, file));
        }
    }
    return compilePoDirectory(poDir, outdir);
}

function compressDistFiles(extraFiles) {
    if (!production) return;
    const filesToGzip = ["index.js", "index.css", ...extraFiles];
    for (const file of filesToGzip) {
        const fullPath = path.join(outdir, file);
        if (fs.existsSync(fullPath)) {
            const raw = fs.readFileSync(fullPath);
            const gz = zlib.gzipSync(raw, { level: 9 });
            fs.writeFileSync(`${fullPath}.gz`, gz);
            fs.unlinkSync(fullPath);
        }
    }
}

const buildOptions = {
    entryPoints: [path.resolve("src/index.tsx")],
    bundle: true,
    outdir,
    entryNames: "index",
    assetNames: "assets/[name]-[hash]",
    format: "iife",
    target: ["es2022", "chrome110", "firefox115", "safari16"],
    minify: production,
    sourcemap: !production,
    loader: {
        ".woff": "file",
        ".woff2": "file",
        ".ttf": "file",
        ".eot": "file",
        ".svg": "dataurl",
        ".png": "dataurl",
    },
    define: {
        "process.env.NODE_ENV": JSON.stringify(production ? "production" : "development"),
    },
    plugins: [
        sassPlugin({
            quietDeps: true,
        }),
        {
            name: "cockpit-static-and-po",
            setup(build) {
                build.onEnd((result) => {
                    if (result.errors.length === 0) {
                        const poFiles = copyStaticAndTranslations();
                        compressDistFiles(poFiles);
                        console.log(
                            `[cockpit-file-viewer] Build complete (${production ? "production" : "development"}, ${poFiles.length} i18n bundles) -> dist/`
                        );
                    }
                });
            },
        },
    ],
};

async function main() {
    fs.rmSync(outdir, { recursive: true, force: true });
    fs.mkdirSync(outdir, { recursive: true });

    if (watch) {
        const ctx = await esbuild.context(buildOptions);
        await ctx.watch();
        console.log("[cockpit-file-viewer] Watching for changes...");
    } else {
        await esbuild.build(buildOptions);
    }
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
