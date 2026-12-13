import hljs from "highlight.js/lib/common";
import { getHighlightLanguage } from "./fileTypes";

export function escapeHtml(str: string): string {
    return str
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
}

/**
 * Highlights source code using highlight.js for a given filename.
 * Falls back cleanly to escaped plain text for very large buffers (>250 KB)
 * to keep editing and previewing responsive.
 */
export function highlightCode(content: string, fileName: string, maxHighlightBytes = 250_000): string {
    if (!content) return "";
    if (content.length > maxHighlightBytes) {
        return escapeHtml(content);
    }
    const lang = getHighlightLanguage(fileName);
    try {
        if (lang && hljs.getLanguage(lang)) {
            return hljs.highlight(content, { language: lang, ignoreIllegals: true }).value;
        }
        return hljs.highlightAuto(content).value;
    } catch {
        return escapeHtml(content);
    }
}
