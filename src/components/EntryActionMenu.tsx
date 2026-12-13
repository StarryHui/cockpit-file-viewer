import React, { useState } from "react";
import {
    Divider,
    Dropdown,
    DropdownItem,
    DropdownList,
    MenuToggle,
    MenuToggleElement,
} from "@patternfly/react-core";
import { EllipsisVIcon } from "@patternfly/react-icons";
import { FileEntry } from "../lib/cockpit";
import { isExtractableArchive, isTextEditable } from "../lib/fileTypes";
import { Strings } from "../i18n";
import type { EntryActions } from "./FileListView";

interface MenuActionItem {
    isSeparator?: boolean;
    title?: string;
    onClick?: () => void;
}

function buildActionList(entry: FileEntry, actions: EntryActions, t: Strings): MenuActionItem[] {
    const items: MenuActionItem[] = [];

    if (entry.isDir) {
        items.push(
            { title: t.openDir, onClick: () => actions.onOpen(entry) },
            { title: t.downloadTarGz, onClick: () => actions.onDownloadArchive(entry, "tar.gz") },
            { title: t.downloadZip, onClick: () => actions.onDownloadArchive(entry, "zip") }
        );
    } else {
        items.push({ title: t.preview, onClick: () => actions.onOpenFullscreen(entry, false) });
        if (isTextEditable(entry.category)) {
            items.push({ title: t.edit, onClick: () => actions.onOpenFullscreen(entry, true) });
        }
        items.push({ title: t.download, onClick: () => actions.onDownload(entry) });
    }

    items.push({ isSeparator: true });
    items.push(
        { title: t.rename, onClick: () => actions.onRename(entry) },
        { title: t.copy, onClick: () => actions.onCopy([entry]) },
        { title: t.move, onClick: () => actions.onMove([entry]) },
        { title: t.chmodChown, onClick: () => actions.onChmod([entry]) },
        { title: t.compress, onClick: () => actions.onCompress([entry]) }
    );

    if (!entry.isDir && isExtractableArchive(entry.name)) {
        items.push(
            { title: t.extract, onClick: () => actions.onExtract(entry, false) },
            { title: t.extractTo, onClick: () => actions.onExtract(entry, true) }
        );
    }

    items.push(
        { title: t.copyPath, onClick: () => actions.onCopyPath(entry) },
        { isSeparator: true },
        { title: t.delete, onClick: () => actions.onDelete([entry]) }
    );

    return items;
}

interface Props {
    entry: FileEntry;
    actions: EntryActions;
    t: Strings;
    buttonClassName?: string;
}

/**
 * Lazy-constructed action menu: builds menu items only when the user actually opens the dropdown,
 * keeping idle row/card render cost near zero in large directories.
 */
export const EntryActionMenu: React.FC<Props> = React.memo(({ entry, actions, t, buttonClassName }) => {
    const [isOpen, setIsOpen] = useState(false);

    return (
        <Dropdown
            isOpen={isOpen}
            onSelect={() => setIsOpen(false)}
            onOpenChange={setIsOpen}
            popperProps={{ position: "right" }}
            toggle={(toggleRef: React.Ref<MenuToggleElement>) => (
                <MenuToggle
                    ref={toggleRef}
                    aria-label={t.actions}
                    variant="plain"
                    onClick={() => setIsOpen((o) => !o)}
                    isExpanded={isOpen}
                    className={buttonClassName}
                >
                    <EllipsisVIcon />
                </MenuToggle>
            )}
        >
            {isOpen && (
                <DropdownList>
                    {buildActionList(entry, actions, t).map((item, idx) =>
                        item.isSeparator ? (
                            <Divider component="li" key={`sep-${idx}`} />
                        ) : (
                            <DropdownItem key={`act-${idx}`} onClick={item.onClick}>
                                {item.title}
                            </DropdownItem>
                        )
                    )}
                </DropdownList>
            )}
        </Dropdown>
    );
});
EntryActionMenu.displayName = "EntryActionMenu";
