import React, {
    useCallback,
    useContext,
    useEffect,
    useRef,
    useState,
} from 'react';
import {
    gql,
    useMutation,
} from '@apollo/client';
import {
    Button,
    Checkbox,
    Modal,
} from '@togglecorp/toggle-ui';

import FileInput from '#components/FileInput';
import FormActions from '#components/FormActions';
import Heading from '#components/Heading';
import Loading from '#components/Loading';
import NonFieldError from '#components/NonFieldError';
import NotificationContext from '#components/NotificationContext';
import {
    SaddUploadPopulationMutation,
    SaddUploadPopulationMutationVariables,
} from '#generated/types';
import { formatNumber } from '#utils/common';

import styles from './styles.module.css';

const SADD_UPLOAD_POPULATION = gql`
    mutation SaddUploadPopulation($file: Upload!, $allowDelete: Boolean) {
        saddUploadPopulation(file: $file, allowDelete: $allowDelete) {
            errors
            ok
            createdCount
            updatedCount
            deletedCount
            missingCountryCount
            missingYears
        }
    }
`;

const WPP_DOWNLOAD_URL = 'https://population.un.org/wpp/downloads?folder=Standard%20Projections&group=CSV%20format';
const SPLIT_FILE_ADVICE = 'Make smaller files with fewer years, and upload them one by one.';

interface UploadWppModalProps {
    onClose: () => void;
    onUpload: () => void;
}

function UploadWppModal(props: UploadWppModalProps) {
    const {
        onClose,
        onUpload,
    } = props;

    const { notify } = useContext(NotificationContext);

    const [selectedFile, setSelectedFile] = useState<File>();
    const [errorMessage, setErrorMessage] = useState<string>();
    // NOTE: Set when the upload needs the permission to delete the data of missing countries
    const [deleteMessage, setDeleteMessage] = useState<string>();
    const [deleteAccepted, setDeleteAccepted] = useState(false);

    const closedRef = useRef(false);
    useEffect(
        () => {
            closedRef.current = false;
            return () => {
                closedRef.current = true;
            };
        },
        [],
    );

    const handleUploadError = useCallback(
        (message: string) => {
            // NOTE: The user can leave the page during the upload
            if (closedRef.current) {
                notify({
                    children: message,
                    variant: 'error',
                });
                return;
            }
            setErrorMessage(message);
        },
        [notify],
    );

    const [
        uploadSaddPopulation,
        { loading: uploadPending },
    ] = useMutation<SaddUploadPopulationMutation, SaddUploadPopulationMutationVariables>(
        SADD_UPLOAD_POPULATION,
        {
            onCompleted: (response) => {
                const { saddUploadPopulation: uploadResponse } = response;
                if (!uploadResponse) {
                    return;
                }
                const {
                    errors,
                    ok,
                    createdCount,
                    updatedCount,
                    deletedCount,
                    missingCountryCount,
                    missingYears,
                } = uploadResponse;
                if (errors && errors.length > 0) {
                    handleUploadError(errors[0].messages);
                    return;
                }
                if (missingCountryCount && missingYears) {
                    setDeleteMessage(`${missingCountryCount === 1 ? '1 country is' : `${missingCountryCount} countries are`} missing from this file. Do you want to delete their data for ${missingYears.join(', ')}?`);
                    return;
                }
                if (ok) {
                    const changes = [
                        { count: createdCount, label: 'added' },
                        { count: updatedCount, label: 'updated' },
                        { count: deletedCount, label: 'deleted' },
                    ]
                        .filter(({ count }) => !!count)
                        .map(({ count, label }) => `${formatNumber(count ?? 0)} ${label}`)
                        .join(', ');

                    notify({
                        children: (
                            <div>
                                SADD population imported successfully:
                                <br />
                                {changes || 'No changes'}
                            </div>
                        ),
                        variant: 'success',
                    });
                    onUpload();
                }
            },
            onError: (error) => {
                handleUploadError(
                    error.networkError
                        ? `The import did not work, or it took too long. ${SPLIT_FILE_ADVICE}`
                        : error.message,
                );
            },
        },
    );

    const handleFileChange = useCallback(
        (file: File | undefined) => {
            setSelectedFile(file);
            setErrorMessage(undefined);
            setDeleteMessage(undefined);
            setDeleteAccepted(false);
        },
        [],
    );

    const handleUploadClick = useCallback(
        () => {
            if (!selectedFile) {
                return;
            }
            setErrorMessage(undefined);
            uploadSaddPopulation({
                variables: {
                    file: selectedFile,
                    allowDelete: deleteAccepted,
                },
                context: {
                    hasUpload: true,
                },
            });
        },
        [selectedFile, deleteAccepted, uploadSaddPopulation],
    );

    const handleClose = useCallback(
        () => {
            if (!uploadPending) {
                onClose();
            }
        },
        [uploadPending, onClose],
    );

    const submitDisabled = uploadPending
        || !selectedFile
        || (!!deleteMessage && !deleteAccepted);

    return (
        <Modal
            heading="Import SADD population"
            onClose={handleClose}
            closeButtonHidden={uploadPending}
            size="small"
            freeHeight
        >
            <div className={styles.content}>
                {uploadPending && (
                    <Loading
                        className={styles.loading}
                        absolute
                    />
                )}
                <div>
                    {'Get "Population on 01 January, by single age" from the '}
                    <a
                        className={styles.link}
                        href={WPP_DOWNLOAD_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                    >
                        UN population page
                    </a>
                    .
                </div>
                <FileInput
                    value={selectedFile}
                    onChange={handleFileChange}
                    accept=".csv"
                    disabled={uploadPending}
                >
                    Upload CSV
                </FileInput>
                <NonFieldError>
                    {errorMessage}
                </NonFieldError>
                {deleteMessage && (
                    <NonFieldError>
                        <div>
                            {deleteMessage}
                        </div>
                        <Checkbox
                            className={styles.deleteCheckbox}
                            name="deleteAccepted"
                            label="Yes, delete the data of the missing countries"
                            value={deleteAccepted}
                            onChange={setDeleteAccepted}
                            disabled={uploadPending}
                        />
                    </NonFieldError>
                )}
                <div className={styles.notes}>
                    <div className={styles.note}>
                        <Heading size="extraSmall">
                            The file needs
                        </Heading>
                        <ul className={styles.list}>
                            <li>One or more complete years</li>
                            <li>All countries, all ages, both sexes</li>
                        </ul>
                    </div>
                    <div className={styles.note}>
                        <Heading size="extraSmall">
                            After the import
                        </Heading>
                        <ul className={styles.list}>
                            <li>Only the years in the file change</li>
                            <li>1 January 2024 is saved as 2023</li>
                        </ul>
                    </div>
                </div>
                <FormActions>
                    <Button
                        name={undefined}
                        onClick={handleClose}
                        disabled={uploadPending}
                    >
                        Cancel
                    </Button>
                    <Button
                        name={undefined}
                        variant="primary"
                        onClick={handleUploadClick}
                        disabled={submitDisabled}
                    >
                        Submit
                    </Button>
                </FormActions>
            </div>
        </Modal>
    );
}

export default UploadWppModal;
