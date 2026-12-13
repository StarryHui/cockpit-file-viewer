/**
 * Cockpit native gettext i18n wrapper.
 * Translations are compiled from `po/*.po` into `po.<lang>.js(.gz)` and loaded
 * automatically via `<script src="po.js">` served by `cockpit-ws` according to
 * Cockpit's Display Language setting.
 */

export function _(text: string): string {
    return window.cockpit?.gettext ? window.cockpit.gettext(text) : text;
}

export function n_(singular: string, plural: string, count: number): string {
    if (window.cockpit?.ngettext) {
        return window.cockpit.ngettext(singular, plural, count);
    }
    return count === 1 ? singular : plural;
}

export function fmt(template: string, ...args: Array<string | number>): string {
    if (window.cockpit?.format) {
        return window.cockpit.format(template, ...args);
    }
    return template.replace(/\$(\d+)/g, (_, idx) => String(args[Number(idx)] ?? ""));
}

export function getStrings() {
    if (window.cockpit?.language) {
        document.documentElement.lang = window.cockpit.language.replace("_", "-");
    }
    document.title = _("File Viewer");

    return {
        appTitle: _("File Viewer"),
        adminActive: _("Administrative access"),
        adminInactive: _("Limited access"),
        home: _("Home"),
        rootDir: _("Root /"),
        up: _("Up"),
        refresh: _("Refresh"),
        upload: _("Upload"),
        newFile: _("New file"),
        newFolder: _("New folder"),
        searchPlaceholder: _("Filter current directory..."),
        showHidden: _("Show hidden files"),
        hideHidden: _("Hide hidden files"),
        thumbnailsOn: _("Thumbnails: On"),
        thumbnailsOff: _("Thumbnails: Off"),
        listView: _("List view"),
        gridView: _("Grid view"),
        togglePreview: _("Toggle preview pane"),
        name: _("Name"),
        size: _("Size"),
        permissions: _("Permissions"),
        owner: _("Owner"),
        modified: _("Modified"),
        actions: _("Actions"),
        itemsCount: (n: number) => fmt(n_("$0 item", "$0 items", n), n),
        selectedCount: (n: number) => fmt(_("$0 selected"), n),
        emptyDir: _("This directory is empty"),
        noMatches: _("No matching files"),
        loading: _("Loading..."),
        preview: _("Preview"),
        edit: _("Edit"),
        save: _("Save"),
        saving: _("Saving..."),
        saved: _("Saved"),
        unsavedChanges: _("Unsaved changes"),
        cancel: _("Cancel"),
        confirm: _("Confirm"),
        close: _("Close"),
        fullscreen: _("Fullscreen"),
        exitFullscreen: _("Exit fullscreen"),
        download: _("Download"),
        downloadTarGz: _("Download (.tar.gz)"),
        downloadZip: _("Download (.zip)"),
        rename: _("Rename"),
        delete: _("Delete"),
        copy: _("Copy"),
        move: _("Move"),
        chmodChown: _("Permissions / Owner"),
        compress: _("Compress"),
        extract: _("Extract here"),
        extractTo: _("Extract to..."),
        copyPath: _("Copy path"),
        pathCopied: _("Path copied"),
        sourceView: _("Source"),
        renderedView: _("Rendered"),
        zoomIn: _("Zoom in"),
        zoomOut: _("Zoom out"),
        resetZoom: _("Reset"),
        rotateRight: _("Rotate 90°"),
        prevImage: _("Previous"),
        nextImage: _("Next"),
        selectFilePrompt: _("Select a file to preview its content"),
        directory: _("Directory"),
        openDir: _("Open directory"),
        binaryFileTitle: _("Binary file"),
        binaryFileDesc: _("This file cannot be previewed inline. Download it to inspect locally."),
        fileTooLargeTitle: _("Large file"),
        fileTooLargeDesc: (size: string, limit: string) =>
            fmt(_("File size is $0, exceeding the inline preview limit ($1)."), size, limit),
        previewHead: _("Preview first 512 KB (read-only)"),
        forceLoadMedia: _("Load preview anyway"),
        truncatedNotice: _("Note: Showing only the first 512 KB (read-only)."),
        dropFilesTitle: _("Drop files to upload to current directory"),
        dropFilesSub: (dir: string) => fmt(_("Target: $0"), dir),
        uploading: _("Uploading"),
        uploadSuccess: (n: number) => fmt(n_("Uploaded $0 file", "Uploaded $0 files", n), n),
        uploadFailed: _("Upload failed"),
        createFileTitle: _("New file"),
        createFolderTitle: _("New folder"),
        enterName: _("Enter name"),
        renameTitle: _("Rename"),
        newName: _("New name"),
        deleteTitle: _("Confirm deletion"),
        deleteConfirmSingle: (name: string, isDir: boolean) =>
            isDir
                ? fmt(_('Permanently delete folder "$0" and all its contents? This cannot be undone.'), name)
                : fmt(_('Permanently delete file "$0"? This cannot be undone.'), name),
        deleteConfirmMulti: (n: number) =>
            fmt(
                n_(
                    "Permanently delete $0 selected item? This cannot be undone.",
                    "Permanently delete $0 selected items? This cannot be undone.",
                    n
                ),
                n
            ),
        copyTitle: _("Copy to..."),
        moveTitle: _("Move to..."),
        targetDirLabel: _("Destination directory"),
        chmodTitle: _("Permissions & ownership"),
        octalModeLabel: _("Octal mode (e.g. 0755, 0644)"),
        ownerLabel: _("Owner (username or UID)"),
        groupLabel: _("Group (group name or GID)"),
        recursiveLabel: _("Apply recursively to subdirectories and files"),
        permRead: _("Read (r)"),
        permWrite: _("Write (w)"),
        permExec: _("Execute (x)"),
        permOwner: _("Owner"),
        permGroup: _("Group"),
        permOther: _("Others"),
        compressTitle: _("Compress items"),
        archiveNameLabel: _("Archive filename"),
        archiveFormatLabel: _("Format"),
        extractTitle: _("Extract archive"),
        extractTargetLabel: _("Destination directory"),
        pathPlaceholder: _("Enter absolute path and press Enter, e.g. /etc/nginx"),
        go: _("Go"),
        symlinkTo: _("Symlink to"),
        clearSelection: _("Clear selection"),
        imageIndex: (i: number, total: number) => fmt(_("$0 / $1"), i, total),
        unsavedConfirm: _("You have unsaved changes. Discard them?"),
        errorPrefix: _("Error: "),
        operationDone: _("Done"),
        linesCount: (n: number) => fmt(n_("$0 line", "$0 lines", n), n),
    };
}

export type Strings = ReturnType<typeof getStrings>;
