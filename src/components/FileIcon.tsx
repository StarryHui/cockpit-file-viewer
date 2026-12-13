import React from "react";
import {
    FolderIcon,
    FileImageIcon,
    FileAudioIcon,
    FileVideoIcon,
    FileCodeIcon,
    FileAltIcon,
    FileArchiveIcon,
    FileIcon as PfFileIcon,
} from "@patternfly/react-icons";
import { FileCategory } from "../lib/fileTypes";

interface Props {
    category: FileCategory;
    size?: "sm" | "md" | "lg";
}

export const FileTypeIcon: React.FC<Props> = ({ category, size = "sm" }) => {
    const cls = `cfv-icon cfv-icon--${category} cfv-icon--${size}`;
    switch (category) {
        case "directory":
            return <FolderIcon className={cls} />;
        case "image":
            return <FileImageIcon className={cls} />;
        case "audio":
            return <FileAudioIcon className={cls} />;
        case "video":
            return <FileVideoIcon className={cls} />;
        case "code":
        case "markdown":
            return <FileCodeIcon className={cls} />;
        case "archive":
            return <FileArchiveIcon className={cls} />;
        case "text":
            return <FileAltIcon className={cls} />;
        default:
            return <PfFileIcon className={cls} />;
    }
};
