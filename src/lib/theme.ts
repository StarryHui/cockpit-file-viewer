/**
 * Synchronizes PatternFly 6 light/dark theme with Cockpit's shell preference.
 * Mirrors official Cockpit `cockpit-dark-theme.ts` behavior.
 */
export function initCockpitTheme(): () => void {
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");

    const applyTheme = (explicitStyle?: string | null) => {
        const style = explicitStyle || localStorage.getItem("shell:style") || "auto";
        const isDark = style === "dark" || (style === "auto" && mediaQuery.matches);
        document.documentElement.classList.toggle("pf-v6-theme-dark", isDark);
        document.documentElement.classList.toggle("pf-theme-dark", isDark);
    };

    const onStorage = (e: StorageEvent) => {
        if (e.key === "shell:style") {
            applyTheme(e.newValue);
        }
    };

    const onCockpitStyle = (e: Event) => {
        const detail = (e as CustomEvent<{ style?: string }>).detail;
        applyTheme(detail?.style);
    };

    const onMediaChange = () => applyTheme();

    applyTheme();
    window.addEventListener("storage", onStorage);
    window.addEventListener("cockpit-style", onCockpitStyle);
    mediaQuery.addEventListener("change", onMediaChange);

    return () => {
        window.removeEventListener("storage", onStorage);
        window.removeEventListener("cockpit-style", onCockpitStyle);
        mediaQuery.removeEventListener("change", onMediaChange);
    };
}
