import React, { useCallback, useState } from 'react';
import { _cs } from '@togglecorp/fujs';
import { Button } from '@togglecorp/toggle-ui';
import {
    IoCloseOutline,
    IoCloudUploadOutline,
    IoDocumentOutline,
} from 'react-icons/io5';

import Filesize from '#components/Filesize';
import FileUploader from '#components/FileUploader';

import styles from './styles.module.css';

interface Props {
    className?: string;
    value: File | undefined;
    onChange: (value: File | undefined) => void;
    accept?: string;
    disabled?: boolean;
    children?: React.ReactNode;
}

// Selects one file, with a button or by dropping the file
function FileInput(props: Props) {
    const {
        className,
        value,
        onChange,
        accept,
        disabled,
        children = 'Upload file',
    } = props;

    const [dragging, setDragging] = useState(false);

    const handleFilesChange = useCallback(
        ([file]: File[]) => {
            if (file) {
                onChange(file);
            }
        },
        [onChange],
    );

    const handleClear = useCallback(
        () => {
            onChange(undefined);
        },
        [onChange],
    );

    const handleDragOver = useCallback(
        (event: React.DragEvent<HTMLDivElement>) => {
            // NOTE: Without this, the browser opens the dropped file
            event.preventDefault();
            setDragging(!disabled);
        },
        [disabled],
    );

    const handleDragLeave = useCallback(
        () => {
            setDragging(false);
        },
        [],
    );

    const handleDrop = useCallback(
        (event: React.DragEvent<HTMLDivElement>) => {
            event.preventDefault();
            setDragging(false);
            if (!disabled) {
                handleFilesChange(Array.from(event.dataTransfer.files));
            }
        },
        [disabled, handleFilesChange],
    );

    return (
        <div
            className={_cs(
                styles.fileInput,
                value && styles.selected,
                dragging && styles.dragging,
                className,
            )}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
        >
            {value ? (
                <>
                    <IoDocumentOutline className={styles.icon} />
                    <div className={styles.details}>
                        <div
                            className={styles.name}
                            title={value.name}
                        >
                            {value.name}
                        </div>
                        <Filesize
                            className={styles.size}
                            value={value.size}
                        />
                    </div>
                    <Button
                        className={styles.clearButton}
                        name={undefined}
                        onClick={handleClear}
                        disabled={disabled}
                        title="Remove file"
                        transparent
                        compact
                        icons={<IoCloseOutline />}
                    />
                </>
            ) : (
                <>
                    <FileUploader
                        name={undefined}
                        onChange={handleFilesChange}
                        accept={accept}
                        disabled={disabled}
                        icons={<IoCloudUploadOutline />}
                        transparent
                    >
                        {children}
                    </FileUploader>
                    <div className={styles.hint}>
                        or drop the file here
                    </div>
                </>
            )}
        </div>
    );
}

export default FileInput;
