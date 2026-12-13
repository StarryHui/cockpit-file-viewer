import React, { useEffect, useState } from "react";
import {
    Button,
    Checkbox,
    Form,
    FormGroup,
    FormSelect,
    FormSelectOption,
    Modal,
    ModalBody,
    ModalFooter,
    ModalHeader,
    TextInput,
} from "@patternfly/react-core";
import { FileEntry } from "../lib/cockpit";
import { formatOctalMode } from "../lib/fileTypes";
import { Strings } from "../i18n";

export type ModalState =
    | { type: "none" }
    | { type: "createFile" }
    | { type: "createFolder" }
    | { type: "rename"; entry: FileEntry }
    | { type: "delete"; entries: FileEntry[] }
    | { type: "copy"; entries: FileEntry[] }
    | { type: "move"; entries: FileEntry[] }
    | { type: "chmod"; entries: FileEntry[] }
    | { type: "compress"; entries: FileEntry[] }
    | { type: "extract"; entry: FileEntry };

interface Props {
    modal: ModalState;
    currentDir: string;
    busy: boolean;
    t: Strings;
    onClose: () => void;
    onCreateFile: (name: string) => void;
    onCreateFolder: (name: string) => void;
    onRename: (entry: FileEntry, newName: string) => void;
    onDelete: (entries: FileEntry[]) => void;
    onCopy: (entries: FileEntry[], targetDir: string) => void;
    onMove: (entries: FileEntry[], targetDir: string) => void;
    onChmod: (entries: FileEntry[], mode: string, owner: string, group: string, recursive: boolean) => void;
    onCompress: (entries: FileEntry[], filename: string, format: "tar.gz" | "zip" | "tar") => void;
    onExtract: (entry: FileEntry, targetDir: string) => void;
}

export const ActionModals: React.FC<Props> = ({
    modal,
    currentDir,
    busy,
    t,
    onClose,
    onCreateFile,
    onCreateFolder,
    onRename,
    onDelete,
    onCopy,
    onMove,
    onChmod,
    onCompress,
    onExtract,
}) => {
    const [textVal, setTextVal] = useState("");
    const [archiveFmt, setArchiveFmt] = useState<"tar.gz" | "zip" | "tar">("tar.gz");
    const [octalMode, setOctalMode] = useState("0644");
    const [ownerVal, setOwnerVal] = useState("");
    const [groupVal, setGroupVal] = useState("");
    const [recursive, setRecursive] = useState(false);

    useEffect(() => {
        if (modal.type === "createFile" || modal.type === "createFolder") {
            setTextVal("");
        } else if (modal.type === "rename") {
            setTextVal(modal.entry.name);
        } else if (modal.type === "copy" || modal.type === "move") {
            setTextVal(currentDir);
        } else if (modal.type === "extract") {
            setTextVal(currentDir);
        } else if (modal.type === "compress") {
            const base = modal.entries.length === 1 ? modal.entries[0].name : "archive";
            setArchiveFmt("tar.gz");
            setTextVal(`${base}.tar.gz`);
        } else if (modal.type === "chmod") {
            const first = modal.entries[0];
            setOctalMode(formatOctalMode(first.mode));
            setOwnerVal(first.owner);
            setGroupVal(first.group);
            setRecursive(false);
        }
    }, [modal, currentDir]);

    if (modal.type === "none") return null;

    const handleArchiveFmtChange = (fmt: "tar.gz" | "zip" | "tar") => {
        setArchiveFmt(fmt);
        const stripped = textVal.replace(/\.(tar\.gz|tgz|zip|tar)$/i, "") || "archive";
        setTextVal(`${stripped}.${fmt}`);
    };

    // Permission bit helpers for chmod matrix
    const numericMode = /^[0-7]{3,4}$/.test(octalMode.trim()) ? parseInt(octalMode.trim(), 8) : 0;
    const togglePermBit = (bit: number) => {
        const next = numericMode ^ bit;
        setOctalMode((next & 0o7777).toString(8).padStart(4, "0"));
    };

    const submitCreate = (e: React.FormEvent) => {
        e.preventDefault();
        const trimmed = textVal.trim();
        if (!trimmed) return;
        if (modal.type === "createFile") onCreateFile(trimmed);
        if (modal.type === "createFolder") onCreateFolder(trimmed);
    };

    if (modal.type === "createFile" || modal.type === "createFolder") {
        const title = modal.type === "createFile" ? t.createFileTitle : t.createFolderTitle;
        return (
            <Modal variant="small" isOpen onClose={onClose}>
                <ModalHeader title={title} />
                <ModalBody>
                    <Form id="cfv-create-form" onSubmit={submitCreate}>
                        <FormGroup label={t.enterName} isRequired fieldId="cfv-create-input">
                            <TextInput
                                id="cfv-create-input"
                                value={textVal}
                                onChange={(_ev, v) => setTextVal(v)}
                                autoFocus
                                isRequired
                            />
                        </FormGroup>
                    </Form>
                </ModalBody>
                <ModalFooter>
                    <Button variant="primary" type="submit" form="cfv-create-form" isLoading={busy} isDisabled={!textVal.trim() || busy}>
                        {t.confirm}
                    </Button>
                    <Button variant="link" onClick={onClose} isDisabled={busy}>
                        {t.cancel}
                    </Button>
                </ModalFooter>
            </Modal>
        );
    }

    if (modal.type === "rename") {
        return (
            <Modal variant="small" isOpen onClose={onClose}>
                <ModalHeader title={t.renameTitle} />
                <ModalBody>
                    <Form
                        id="cfv-rename-form"
                        onSubmit={(e) => {
                            e.preventDefault();
                            if (textVal.trim()) onRename(modal.entry, textVal.trim());
                        }}
                    >
                        <FormGroup label={t.newName} isRequired fieldId="cfv-rename-input">
                            <TextInput
                                id="cfv-rename-input"
                                value={textVal}
                                onChange={(_ev, v) => setTextVal(v)}
                                autoFocus
                                isRequired
                            />
                        </FormGroup>
                    </Form>
                </ModalBody>
                <ModalFooter>
                    <Button
                        variant="primary"
                        type="submit"
                        form="cfv-rename-form"
                        isLoading={busy}
                        isDisabled={!textVal.trim() || textVal.trim() === modal.entry.name || busy}
                    >
                        {t.confirm}
                    </Button>
                    <Button variant="link" onClick={onClose} isDisabled={busy}>
                        {t.cancel}
                    </Button>
                </ModalFooter>
            </Modal>
        );
    }

    if (modal.type === "delete") {
        const msg =
            modal.entries.length === 1
                ? t.deleteConfirmSingle(modal.entries[0].name, modal.entries[0].isDir)
                : t.deleteConfirmMulti(modal.entries.length);
        return (
            <Modal variant="small" isOpen onClose={onClose}>
                <ModalHeader title={t.deleteTitle} titleIconVariant="warning" />
                <ModalBody>
                    <p>{msg}</p>
                </ModalBody>
                <ModalFooter>
                    <Button variant="danger" onClick={() => onDelete(modal.entries)} isLoading={busy} isDisabled={busy}>
                        {t.delete}
                    </Button>
                    <Button variant="link" onClick={onClose} isDisabled={busy}>
                        {t.cancel}
                    </Button>
                </ModalFooter>
            </Modal>
        );
    }

    if (modal.type === "copy" || modal.type === "move") {
        const title = modal.type === "copy" ? t.copyTitle : t.moveTitle;
        return (
            <Modal variant="small" isOpen onClose={onClose}>
                <ModalHeader title={title} />
                <ModalBody>
                    <Form
                        id="cfv-copymove-form"
                        onSubmit={(e) => {
                            e.preventDefault();
                            if (!textVal.trim()) return;
                            if (modal.type === "copy") onCopy(modal.entries, textVal.trim());
                            else onMove(modal.entries, textVal.trim());
                        }}
                    >
                        <FormGroup label={t.targetDirLabel} isRequired fieldId="cfv-target-dir">
                            <TextInput
                                id="cfv-target-dir"
                                value={textVal}
                                onChange={(_ev, v) => setTextVal(v)}
                                autoFocus
                                isRequired
                            />
                        </FormGroup>
                    </Form>
                </ModalBody>
                <ModalFooter>
                    <Button variant="primary" type="submit" form="cfv-copymove-form" isLoading={busy} isDisabled={!textVal.trim() || busy}>
                        {t.confirm}
                    </Button>
                    <Button variant="link" onClick={onClose} isDisabled={busy}>
                        {t.cancel}
                    </Button>
                </ModalFooter>
            </Modal>
        );
    }

    if (modal.type === "chmod") {
        const hasDir = modal.entries.some((e) => e.isDir);
        const rows = [
            { label: t.permOwner, r: 0o400, w: 0o200, x: 0o100 },
            { label: t.permGroup, r: 0o040, w: 0o020, x: 0o010 },
            { label: t.permOther, r: 0o004, w: 0o002, x: 0o001 },
        ];
        return (
            <Modal variant="small" isOpen onClose={onClose}>
                <ModalHeader title={t.chmodTitle} />
                <ModalBody>
                    <Form
                        id="cfv-chmod-form"
                        onSubmit={(e) => {
                            e.preventDefault();
                            onChmod(modal.entries, octalMode, ownerVal, groupVal, recursive);
                        }}
                    >
                        <FormGroup label={t.octalModeLabel} fieldId="cfv-octal">
                            <TextInput
                                id="cfv-octal"
                                value={octalMode}
                                onChange={(_ev, v) => setOctalMode(v)}
                            />
                        </FormGroup>
                        <div className="cfv-perm-grid">
                            <div className="cfv-perm-header" />
                            <div className="cfv-perm-header">{t.permRead}</div>
                            <div className="cfv-perm-header">{t.permWrite}</div>
                            <div className="cfv-perm-header">{t.permExec}</div>
                            {rows.map((row) => (
                                <React.Fragment key={row.label}>
                                    <div className="cfv-perm-row-label">{row.label}</div>
                                    <div>
                                        <Checkbox
                                            id={`perm-${row.r}`}
                                            aria-label={`${row.label} read`}
                                            isChecked={Boolean(numericMode & row.r)}
                                            onChange={() => togglePermBit(row.r)}
                                        />
                                    </div>
                                    <div>
                                        <Checkbox
                                            id={`perm-${row.w}`}
                                            aria-label={`${row.label} write`}
                                            isChecked={Boolean(numericMode & row.w)}
                                            onChange={() => togglePermBit(row.w)}
                                        />
                                    </div>
                                    <div>
                                        <Checkbox
                                            id={`perm-${row.x}`}
                                            aria-label={`${row.label} execute`}
                                            isChecked={Boolean(numericMode & row.x)}
                                            onChange={() => togglePermBit(row.x)}
                                        />
                                    </div>
                                </React.Fragment>
                            ))}
                        </div>
                        <FormGroup label={t.ownerLabel} fieldId="cfv-owner">
                            <TextInput
                                id="cfv-owner"
                                value={ownerVal}
                                onChange={(_ev, v) => setOwnerVal(v)}
                            />
                        </FormGroup>
                        <FormGroup label={t.groupLabel} fieldId="cfv-group">
                            <TextInput
                                id="cfv-group"
                                value={groupVal}
                                onChange={(_ev, v) => setGroupVal(v)}
                            />
                        </FormGroup>
                        {hasDir && (
                            <Checkbox
                                id="cfv-chmod-recursive"
                                label={t.recursiveLabel}
                                isChecked={recursive}
                                onChange={(_ev, c) => setRecursive(c)}
                            />
                        )}
                    </Form>
                </ModalBody>
                <ModalFooter>
                    <Button variant="primary" type="submit" form="cfv-chmod-form" isLoading={busy} isDisabled={busy}>
                        {t.confirm}
                    </Button>
                    <Button variant="link" onClick={onClose} isDisabled={busy}>
                        {t.cancel}
                    </Button>
                </ModalFooter>
            </Modal>
        );
    }

    if (modal.type === "compress") {
        return (
            <Modal variant="small" isOpen onClose={onClose}>
                <ModalHeader title={t.compressTitle} />
                <ModalBody>
                    <Form
                        id="cfv-compress-form"
                        onSubmit={(e) => {
                            e.preventDefault();
                            if (textVal.trim()) onCompress(modal.entries, textVal.trim(), archiveFmt);
                        }}
                    >
                        <FormGroup label={t.archiveFormatLabel} fieldId="cfv-arch-fmt">
                            <FormSelect
                                id="cfv-arch-fmt"
                                value={archiveFmt}
                                onChange={(_ev, v) => handleArchiveFmtChange(v as "tar.gz" | "zip" | "tar")}
                            >
                                <FormSelectOption value="tar.gz" label=".tar.gz (gzip)" />
                                <FormSelectOption value="zip" label=".zip" />
                                <FormSelectOption value="tar" label=".tar" />
                            </FormSelect>
                        </FormGroup>
                        <FormGroup label={t.archiveNameLabel} isRequired fieldId="cfv-arch-name">
                            <TextInput
                                id="cfv-arch-name"
                                value={textVal}
                                onChange={(_ev, v) => setTextVal(v)}
                                autoFocus
                                isRequired
                            />
                        </FormGroup>
                    </Form>
                </ModalBody>
                <ModalFooter>
                    <Button variant="primary" type="submit" form="cfv-compress-form" isLoading={busy} isDisabled={!textVal.trim() || busy}>
                        {t.confirm}
                    </Button>
                    <Button variant="link" onClick={onClose} isDisabled={busy}>
                        {t.cancel}
                    </Button>
                </ModalFooter>
            </Modal>
        );
    }

    if (modal.type === "extract") {
        return (
            <Modal variant="small" isOpen onClose={onClose}>
                <ModalHeader title={t.extractTitle} />
                <ModalBody>
                    <Form
                        id="cfv-extract-form"
                        onSubmit={(e) => {
                            e.preventDefault();
                            if (textVal.trim()) onExtract(modal.entry, textVal.trim());
                        }}
                    >
                        <FormGroup label={t.extractTargetLabel} isRequired fieldId="cfv-extract-dir">
                            <TextInput
                                id="cfv-extract-dir"
                                value={textVal}
                                onChange={(_ev, v) => setTextVal(v)}
                                autoFocus
                                isRequired
                            />
                        </FormGroup>
                    </Form>
                </ModalBody>
                <ModalFooter>
                    <Button variant="primary" type="submit" form="cfv-extract-form" isLoading={busy} isDisabled={!textVal.trim() || busy}>
                        {t.confirm}
                    </Button>
                    <Button variant="link" onClick={onClose} isDisabled={busy}>
                        {t.cancel}
                    </Button>
                </ModalFooter>
            </Modal>
        );
    }

    return null;
};
