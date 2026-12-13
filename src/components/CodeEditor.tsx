import React, { useMemo, useRef } from "react";
import { highlightCode } from "../lib/highlight";

interface Props {
    value: string;
    fileName: string;
    onChange: (next: string) => void;
}

/**
 * Lightweight code editor with synchronized line numbers and live highlight.js syntax coloring.
 * Uses a single scroll container with a CSS Grid overlay so textarea and highlighted <pre>
 * can never drift out of scroll alignment (vertical or horizontal).
 */
export const CodeEditor: React.FC<Props> = ({ value, fileName, onChange }) => {
    const surfaceRef = useRef<HTMLDivElement | null>(null);
    const gutterRef = useRef<HTMLDivElement | null>(null);

    const lineCount = useMemo(() => {
        if (!value) return 1;
        let count = 1;
        for (let i = 0; i < value.length; i++) {
            if (value.charCodeAt(i) === 10) count++;
        }
        return count;
    }, [value]);

    const highlightedHtml = useMemo(() => {
        const html = highlightCode(value, fileName);
        // Ensure a trailing newline renders an empty line of matching height in <pre>
        return value.endsWith("\n") ? `${html}\n ` : html || " ";
    }, [value, fileName]);

    const gutterLines = useMemo(() => {
        const nums: string[] = new Array(lineCount);
        for (let i = 0; i < lineCount; i++) {
            nums[i] = String(i + 1);
        }
        return nums.join("\n");
    }, [lineCount]);

    const syncScroll = () => {
        if (surfaceRef.current && gutterRef.current) {
            gutterRef.current.scrollTop = surfaceRef.current.scrollTop;
        }
    };

    return (
        <div className="cfv-code-editor">
            <div ref={gutterRef} className="cfv-editor-gutter" aria-hidden="true">
                {gutterLines}
            </div>
            <div ref={surfaceRef} className="cfv-editor-surface" onScroll={syncScroll}>
                <div className="cfv-editor-stack">
                    <pre
                        className="cfv-editor-highlight hljs"
                        aria-hidden="true"
                        dangerouslySetInnerHTML={{ __html: highlightedHtml }}
                    />
                    <textarea
                        className="cfv-editor-input"
                        value={value}
                        spellCheck={false}
                        autoCapitalize="off"
                        autoComplete="off"
                        autoCorrect="off"
                        wrap="off"
                        onChange={(e) => onChange(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === "Tab") {
                                e.preventDefault();
                                const el = e.currentTarget;
                                const start = el.selectionStart;
                                const end = el.selectionEnd;
                                const next = value.slice(0, start) + "  " + value.slice(end);
                                onChange(next);
                                requestAnimationFrame(() => {
                                    el.selectionStart = el.selectionEnd = start + 2;
                                });
                            }
                        }}
                    />
                </div>
            </div>
        </div>
    );
};
