/**
 * Zero-dependency GNU gettext .po -> Cockpit po.<lang>.js compiler.
 * Produces the exact `cockpit.locale({...})` format expected by cockpit-ws.
 */

import fs from "node:fs";
import path from "node:path";

function unescapePoString(str) {
    let out = "";
    for (let i = 0; i < str.length; i++) {
        if (str[i] === "\\" && i + 1 < str.length) {
            const next = str[++i];
            switch (next) {
                case "n": out += "\n"; break;
                case "r": out += "\r"; break;
                case "t": out += "\t"; break;
                case "\"": out += "\""; break;
                case "\\": out += "\\"; break;
                default: out += "\\" + next; break;
            }
        } else {
            out += str[i];
        }
    }
    return out;
}

function extractQuoted(line) {
    const first = line.indexOf("\"");
    const last = line.lastIndexOf("\"");
    if (first === -1 || last <= first) return "";
    return unescapePoString(line.slice(first + 1, last));
}

export function parsePoFile(content) {
    const entries = [];
    let current = null;
    let activeField = null;
    let activePluralIdx = 0;

    const flush = () => {
        if (current && current.msgid !== null) {
            entries.push(current);
        }
        current = null;
        activeField = null;
    };

    const ensureCurrent = () => {
        if (!current) {
            current = {
                msgctxt: null,
                msgid: null,
                msgid_plural: null,
                msgstr: [],
                isManifest: false,
            };
        }
    };

    for (const rawLine of content.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (line === "") {
            flush();
            continue;
        }
        if (line.startsWith("#:")) {
            ensureCurrent();
            if (line.includes("manifest.json")) {
                current.isManifest = true;
            }
            continue;
        }
        if (line.startsWith("#")) {
            continue;
        }

        if (line.startsWith("msgctxt ")) {
            ensureCurrent();
            current.msgctxt = extractQuoted(line);
            activeField = "msgctxt";
        } else if (line.startsWith("msgid_plural ")) {
            ensureCurrent();
            current.msgid_plural = extractQuoted(line);
            activeField = "msgid_plural";
        } else if (line.startsWith("msgid ")) {
            ensureCurrent();
            current.msgid = extractQuoted(line);
            activeField = "msgid";
        } else if (line.startsWith("msgstr[")) {
            ensureCurrent();
            const m = line.match(/^msgstr\[(\d+)\]/);
            activePluralIdx = m ? Number(m[1]) : 0;
            current.msgstr[activePluralIdx] = extractQuoted(line);
            activeField = "msgstr_plural";
        } else if (line.startsWith("msgstr ")) {
            ensureCurrent();
            current.msgstr[0] = extractQuoted(line);
            activeField = "msgstr";
        } else if (line.startsWith("\"") && current && activeField) {
            const chunk = extractQuoted(line);
            if (activeField === "msgctxt") current.msgctxt += chunk;
            else if (activeField === "msgid") current.msgid += chunk;
            else if (activeField === "msgid_plural") current.msgid_plural += chunk;
            else if (activeField === "msgstr") current.msgstr[0] = (current.msgstr[0] || "") + chunk;
            else if (activeField === "msgstr_plural") {
                current.msgstr[activePluralIdx] = (current.msgstr[activePluralIdx] || "") + chunk;
            }
        }
    }
    flush();
    return entries;
}

function getPluralFnSource(headerText) {
    const match = headerText.match(/Plural-Forms:\s*nplurals=\d+;\s*plural=([^;\n]+);?/i);
    if (!match) return "(n) => (n != 1 ? 1 : 0)";
    const expr = match[1].trim();
    // Safe subset validation: only allow n, digits, whitespace, and standard JS arithmetic/ternary operators
    if (/^[n0-9\s%!=<>?:&|()+-]+$/.test(expr)) {
        return `(n) => (${expr})`;
    }
    return "(n) => (n != 1 ? 1 : 0)";
}

function serializeCockpitLocale(language, pluralFnSrc, dictEntries) {
    const lines = [
        "cockpit.locale({",
        " \"\": {",
        `  "plural-forms": ${pluralFnSrc},`,
        `  "language": ${JSON.stringify(language)},`,
        '  "language-direction": "ltr"',
        " }",
    ];

    for (const [key, val] of Object.entries(dictEntries)) {
        lines[lines.length - 1] += ",";
        lines.push(` ${JSON.stringify(key)}: ${JSON.stringify(val)}`);
    }
    lines.push("});\n");
    return lines.join("\n");
}

export function compilePoDirectory(poDir, outDir) {
    if (!fs.existsSync(poDir)) return [];
    const generated = [];

    for (const file of fs.readdirSync(poDir)) {
        if (!file.endsWith(".po")) continue;
        const lang = file.slice(0, -3); // e.g. zh_CN, zh_TW
        const raw = fs.readFileSync(path.join(poDir, file), "utf8");
        const entries = parsePoFile(raw);

        let headerText = "";
        const appDict = {};
        const manifestDict = {};

        for (const entry of entries) {
            if (entry.msgid === "") {
                headerText = entry.msgstr[0] || "";
                continue;
            }
            const hasTranslation = entry.msgstr.some((s) => s && s.length > 0);
            if (!hasTranslation) continue;

            const key = entry.msgctxt ? `${entry.msgctxt}\u0004${entry.msgid}` : entry.msgid;
            // Cockpit po.js format: [msgid_plural_or_null, msgstr0, msgstr1, ...]
            const value = [entry.msgid_plural ?? null, ...entry.msgstr];

            appDict[key] = value;
            if (entry.isManifest) {
                manifestDict[key] = value;
            }
        }

        const pluralFn = getPluralFnSource(headerText);

        const appOutName = `po.${lang}.js`;
        fs.writeFileSync(
            path.join(outDir, appOutName),
            serializeCockpitLocale(lang, pluralFn, appDict),
            "utf8"
        );
        generated.push(appOutName);

        if (Object.keys(manifestDict).length > 0) {
            const manifestOutName = `po.manifest.${lang}.js`;
            fs.writeFileSync(
                path.join(outDir, manifestOutName),
                serializeCockpitLocale(lang, pluralFn, manifestDict),
                "utf8"
            );
            generated.push(manifestOutName);
        }
    }

    return generated;
}
