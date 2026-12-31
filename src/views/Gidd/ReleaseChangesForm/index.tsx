import React, {
    useCallback,
    useContext,
    useState,
} from 'react';
import { gql, useMutation } from '@apollo/client';
import { getOperationName } from 'apollo-link';
import {
    Button,
    ConfirmButton,
    InputContainer,
    Modal,
    TextArea,
} from '@togglecorp/toggle-ui';
import { removeNull } from '@togglecorp/toggle-form';
import { IoDownloadOutline } from 'react-icons/io5';

import FileUploader from '#components/FileUploader';
import FormActions from '#components/FormActions';
import Loading from '#components/Loading';
import { DOWNLOADS_COUNT } from '#components/Navbar/Downloads';
import NonFieldError from '#components/NonFieldError';
import NotificationContext from '#components/NotificationContext';
import Row from '#components/Row';
import TextBlock from '#components/TextBlock';
import { ObjectError, transformToFormError } from '#utils/errorTransform';
import {
    ExportGiddUpdatedDisplacementsMutation,
    ExportGiddUpdatedDisplacementsMutationVariables,
    GiddReleaseListQuery,
    SaveGiddReleaseChangesMutation,
    SaveGiddReleaseChangesMutationVariables,
    UpdateGiddReleaseMutation,
    UpdateGiddReleaseMutationVariables,
} from '#generated/types';

import { UPDATE_GIDD_RELEASE } from '../ReleaseFormModal';
import ReleaseName from '../ReleaseName';
import { getChangesLabel } from '../ReleasesTable/ReleaseChanges';
import styles from './styles.module.css';

const downloadsCountQueryName = getOperationName(DOWNLOADS_COUNT);

const GIDD_UPDATED_DISPLACEMENTS_DOWNLOAD = gql`
    mutation ExportGiddUpdatedDisplacements(
        $filters: UpdatedDisplacementExportFilterDataInputType!,
    ) {
        exportGiddUpdatedDisplacements(
            filters: $filters,
        ) {
            errors
            ok
        }
    }
`;

const SAVE_CHANGES = gql`
    mutation SaveGiddReleaseChanges(
        $releaseId: ID!,
        $file: Upload!,
        $revisionNote: String,
    ) {
        saveGiddReleaseRevisions(
            releaseId: $releaseId,
            file: $file,
            revisionNote: $revisionNote,
        ) {
            errors
            ok
        }
    }
`;

type Release = NonNullable<NonNullable<GiddReleaseListQuery['giddReleases']>['results']>[number];

interface FormError {
    $internal?: string;
    fields?: {
        file?: string;
        revisionNote?: string;
    };
}

interface Props {
    release: Pick<Release, 'id' | 'name' | 'version' | 'isLive' | 'isVisibleInGidd' | 'statusDisplay'>;
    savedCount: number;
    savedNote: string;
    onClose: () => void;
    onSuccess: () => void;
}

function ReleaseChangesForm(props: Props) {
    const {
        release,
        savedCount,
        savedNote,
        onClose,
        onSuccess,
    } = props;

    const { notify, notifyGQLError } = useContext(NotificationContext);

    const [file, setFile] = useState<File>();
    const [note, setNote] = useState<string | undefined>(savedNote || undefined);
    const [error, setError] = useState<FormError>();

    const hasSavedChanges = savedCount > 0;
    const newNote = note?.trim() ?? '';

    const [
        exportUpdatedDisplacements,
        { loading: exporting },
    ] = useMutation<
        ExportGiddUpdatedDisplacementsMutation,
        ExportGiddUpdatedDisplacementsMutationVariables
    >(
        GIDD_UPDATED_DISPLACEMENTS_DOWNLOAD,
        {
            variables: { filters: {} },
            refetchQueries: downloadsCountQueryName ? [downloadsCountQueryName] : undefined,
            onCompleted: (response) => {
                const { exportGiddUpdatedDisplacements: exportResponse } = response;
                if (!exportResponse) {
                    return;
                }

                const { errors, ok } = exportResponse;
                if (errors) {
                    notifyGQLError(errors);
                }
                if (ok) {
                    notify({ children: 'Export started successfully!' });
                }
            },
            onError: (err) => {
                notify({
                    children: err.message,
                    variant: 'error',
                });
            },
        },
    );

    const handleExport = useCallback(
        () => {
            exportUpdatedDisplacements();
        },
        [exportUpdatedDisplacements],
    );

    const handleResponse = useCallback(
        (response: { ok?: boolean | null, errors?: unknown[] | null } | null | undefined) => {
            if (!response) {
                return;
            }
            const { errors, ok } = response;
            if (errors) {
                setError(transformToFormError(removeNull(errors) as ObjectError[]));
                notifyGQLError(errors);
            }
            if (ok) {
                notify({
                    children: 'Changes saved successfully!',
                    variant: 'success',
                });
                onSuccess();
            }
        },
        [notify, notifyGQLError, onSuccess],
    );

    const handleSaveError = useCallback(
        (err: Error) => {
            notify({
                children: err.message,
                variant: 'error',
            });
            setError({ $internal: err.message });
        },
        [notify],
    );

    const [
        saveChanges,
        { loading: savingChanges },
    ] = useMutation<SaveGiddReleaseChangesMutation, SaveGiddReleaseChangesMutationVariables>(
        SAVE_CHANGES,
        {
            onCompleted: (response) => handleResponse(response.saveGiddReleaseRevisions),
            onError: handleSaveError,
        },
    );

    const [
        updateRelease,
        { loading: updatingRelease },
    ] = useMutation<UpdateGiddReleaseMutation, UpdateGiddReleaseMutationVariables>(
        UPDATE_GIDD_RELEASE,
        {
            onCompleted: (response) => handleResponse(response.updateGiddRelease),
            onError: handleSaveError,
        },
    );

    const handleFileChange = useCallback(
        ([newFile]: File[]) => {
            setFile(newFile);
            setError(undefined);
        },
        [],
    );

    const handleSave = useCallback(
        () => {
            setError(undefined);
            // NOTE: the upload needs a file, so a change of only the note is saved
            // through the release update
            if (file) {
                saveChanges({
                    variables: {
                        releaseId: release.id,
                        file,
                        revisionNote: newNote,
                    },
                    context: {
                        hasUpload: true, // activate Upload link
                    },
                });
            } else {
                updateRelease({
                    variables: {
                        data: {
                            id: release.id,
                            revisionNote: newNote || null,
                        },
                    },
                });
            }
        },
        [file, saveChanges, updateRelease, release.id, newNote],
    );

    const saving = savingChanges || updatingRelease;
    const noteOnlyChange = hasSavedChanges && newNote !== savedNote;
    const saveDisabled = saving || !(file || noteOnlyChange);

    return (
        <Modal
            heading={hasSavedChanges ? 'Edit Changes' : 'Add Changes'}
            onClose={onClose}
            closeButtonHidden={saving}
            size="small"
            freeHeight
            footer={(
                <FormActions>
                    <Button
                        name={undefined}
                        onClick={onClose}
                        disabled={saving}
                    >
                        Cancel
                    </Button>
                    {file && hasSavedChanges ? (
                        <ConfirmButton
                            name={undefined}
                            variant="primary"
                            onConfirm={handleSave}
                            disabled={saveDisabled}
                            confirmationHeader="Replace Saved Changes"
                            confirmationMessage={`The ${getChangesLabel(savedCount)} saved for ${release.name} will be replaced by the rows in ${file.name}. This can't be undone.`}
                        >
                            Submit
                        </ConfirmButton>
                    ) : (
                        <Button
                            name={undefined}
                            variant="primary"
                            onClick={handleSave}
                            disabled={saveDisabled}
                        >
                            Submit
                        </Button>
                    )}
                </FormActions>
            )}
        >
            <div className={styles.content}>
                {saving && <Loading absolute />}
                <NonFieldError>
                    {error?.$internal}
                </NonFieldError>
                <Row>
                    <TextBlock
                        label="Release"
                        value={(
                            <ReleaseName
                                title={release.name}
                                isLive={release.isLive}
                            />
                        )}
                    />
                    <TextBlock
                        label="Version"
                        value={release.version}
                    />
                    <TextBlock
                        label="Status"
                        value={release.statusDisplay}
                    />
                </Row>
                <InputContainer
                    label={hasSavedChanges ? 'File' : 'File *'}
                    hint=".xlsx with columns iso3, year, cause and category."
                    error={error?.fields?.file}
                    disabled={saving}
                    input={(
                        <div className={styles.fileName}>
                            {file?.name ?? 'No file chosen'}
                        </div>
                    )}
                    actions={(
                        <FileUploader
                            accept=".xlsx"
                            onChange={handleFileChange}
                            disabled={saving}
                        >
                            Choose File
                        </FileUploader>
                    )}
                />
                <div>
                    <Button
                        name={undefined}
                        onClick={handleExport}
                        disabled={exporting}
                        icons={<IoDownloadOutline />}
                        transparent
                        compact
                    >
                        Download Latest Figures
                    </Button>
                    <div className={styles.hint}>
                        The figures that would be published now. For checking only,
                        it can&apos;t be uploaded here.
                    </div>
                </div>
                <TextArea
                    label="Revision Note"
                    name="note"
                    value={note}
                    onChange={setNote}
                    error={error?.fields?.revisionNote}
                    hint={file && savedNote ? 'Leave blank to keep the current note.' : undefined}
                    disabled={saving}
                    rows={5}
                />
                {release.isLive && release.isVisibleInGidd && (
                    <div>
                        This release is live, so the public GIDD exports will update too.
                    </div>
                )}
            </div>
        </Modal>
    );
}

export default ReleaseChangesForm;
