import React, { useContext, useCallback } from 'react';
import {
    Button,
    DateInput,
    Modal,
    TextArea,
    TextInput,
} from '@togglecorp/toggle-ui';
import { IoCalculatorOutline, IoEyeOffOutline } from 'react-icons/io5';
import {
    useForm,
    removeNull,
    ObjectSchema,
    requiredStringCondition,
    requiredCondition,
    PartialForm,
    PurgeNull,
} from '@togglecorp/toggle-form';
import { gql, useMutation, useQuery } from '@apollo/client';
import { formatDateToString } from '@togglecorp/fujs';

import FormActions from '#components/FormActions';
import NonFieldError from '#components/NonFieldError';
import Loading from '#components/Loading';
import MarkdownEditor from '#components/MarkdownEditor';
import Row from '#components/Row';
import { getDateFromDateString } from '#utils/common';
import NotificationContext from '#components/NotificationContext';
import { transformToFormError } from '#utils/errorTransform';
import {
    CreateGiddReleaseMutation,
    CreateGiddReleaseMutationVariables,
    UpdateGiddReleaseMutation,
    UpdateGiddReleaseMutationVariables,
    GiddReleaseForEditQuery,
    GiddReleaseForEditQueryVariables,
} from '#generated/types';

import styles from './styles.module.css';

const CREATE_GIDD_RELEASE = gql`
    mutation CreateGiddRelease($data: GiddReleaseCreateInputType!) {
        createGiddRelease(data: $data) {
            ok
            errors
            result {
                id
                name
                version
            }
        }
    }
`;

const GIDD_RELEASE_FOR_EDIT = gql`
    query GiddReleaseForEdit($id: ID!) {
        giddRelease(id: $id) {
            id
            name
            version
            releaseDate
            notes
            citation
            revisionNote
        }
    }
`;

const UPDATE_GIDD_RELEASE = gql`
    mutation UpdateGiddRelease($data: GiddReleaseUpdateInputType!) {
        updateGiddRelease(data: $data) {
            ok
            errors
            result {
                id
                name
                version
            }
        }
    }
`;

type CreateReleaseFields = CreateGiddReleaseMutationVariables['data'];
type UpdateReleaseFields = UpdateGiddReleaseMutationVariables['data'];
// NOTE: the server accepts the revision note only on update
type ReleaseFormFields = CreateReleaseFields & Pick<UpdateReleaseFields, 'revisionNote'>;
type FormType = PurgeNull<PartialForm<ReleaseFormFields>>;

type FormSchema = ObjectSchema<FormType>;
type FormSchemaFields = ReturnType<FormSchema['fields']>;

const versionPlaceholder = '[version]';
const releaseDatePlaceholder = '[release date]';

// NOTE: the exports publish the citation, so generated placeholders must be
// filled before saving
function citationPlaceholderCondition(citation: string | null | undefined) {
    return citation?.includes(versionPlaceholder) || citation?.includes(releaseDatePlaceholder)
        ? `Replace ${versionPlaceholder} and ${releaseDatePlaceholder} before saving`
        : undefined;
}

// NOTE: isVisibleInGidd is not part of the form; a release stays hidden
// until it is published
const schema: FormSchema = {
    fields: (): FormSchemaFields => ({
        name: [requiredStringCondition],
        version: [requiredStringCondition],
        releaseDate: [requiredCondition],
        notes: [requiredStringCondition],
        citation: [requiredStringCondition, citationPlaceholderCondition],
        revisionNote: [],
    }),
};

// Auto-generate function that is also used for the hint
function generateCitation(version?: string | undefined, releaseDate?: string | undefined) {
    const date = releaseDate
        ? getDateFromDateString(releaseDate).toLocaleDateString(
            'en-GB',
            { day: 'numeric', month: 'long', year: 'numeric' },
        )
        : releaseDatePlaceholder;
    return `Internal Displacement Monitoring Centre (IDMC). Global Internal Displacement Database, release ${version || versionPlaceholder}, ${date}. Available at: https://www.internal-displacement.org/database/displacement-data/`;
}

const defaultFormValues: PartialForm<FormType> = {
    releaseDate: formatDateToString(new Date(), 'yyyy-MM-dd'),
};

interface Props {
    // NOTE: create a new draft release when id is not set
    id?: string;
    onClose: () => void;
    onSuccess: () => void;
}

function ReleaseFormModal(props: Props) {
    const {
        id,
        onClose,
        onSuccess,
    } = props;

    const {
        value,
        error,
        onValueChange,
        validate,
        onErrorSet,
        onValueSet,
    } = useForm(defaultFormValues, schema);

    const {
        notify,
        notifyGQLError,
    } = useContext(NotificationContext);

    const { loading: releaseLoading } = useQuery<
        GiddReleaseForEditQuery,
        GiddReleaseForEditQueryVariables
    >(GIDD_RELEASE_FOR_EDIT, {
        skip: !id,
        variables: id ? { id } : undefined,
        onCompleted: (response) => {
            const release = response.giddRelease;
            if (release) {
                onValueSet({
                    name: release.name,
                    version: release.version,
                    releaseDate: release.releaseDate,
                    notes: release.notes,
                    citation: release.citation,
                    revisionNote: release.revisionNote ?? undefined,
                });
            }
        },
    });

    const handleResponse = useCallback(
        (
            res: CreateGiddReleaseMutation['createGiddRelease'] | UpdateGiddReleaseMutation['updateGiddRelease'],
            successMessage: string,
        ) => {
            if (!res) {
                return;
            }
            if (res.errors) {
                onErrorSet(transformToFormError(removeNull(res.errors)));
                notifyGQLError(res.errors);
            }
            if (res.ok && res.result) {
                notify({
                    children: successMessage,
                    variant: 'success',
                });
                onSuccess();
                onClose();
            }
        },
        [onErrorSet, notifyGQLError, notify, onSuccess, onClose],
    );

    const handleError = useCallback(
        (err: Error) => {
            notify({
                children: err.message,
                variant: 'error',
            });
            onErrorSet({ $internal: err.message });
        },
        [notify, onErrorSet],
    );

    const [
        createRelease,
        { loading: createLoading },
    ] = useMutation<CreateGiddReleaseMutation, CreateGiddReleaseMutationVariables>(
        CREATE_GIDD_RELEASE,
        {
            onCompleted: (response) => handleResponse(
                response.createGiddRelease,
                `Draft release "${response.createGiddRelease?.result?.name}" created!`,
            ),
            onError: handleError,
        },
    );

    const [
        updateRelease,
        { loading: updateLoading },
    ] = useMutation<UpdateGiddReleaseMutation, UpdateGiddReleaseMutationVariables>(
        UPDATE_GIDD_RELEASE,
        {
            onCompleted: (response) => handleResponse(
                response.updateGiddRelease,
                `Release "${response.updateGiddRelease?.result?.name}" updated!`,
            ),
            onError: handleError,
        },
    );

    const loading = releaseLoading || createLoading || updateLoading;

    const autoGenerateCitation = useCallback(
        () => onValueChange(
            generateCitation(value.version, value.releaseDate),
            'citation' as const,
        ),
        [onValueChange, value.version, value.releaseDate],
    );

    const handleSubmit = useCallback(
        () => {
            const result = validate();
            onErrorSet(result.error);
            if (result.errored) {
                return;
            }
            // NOTE: validate sets empty fields to null, and the server refuses
            // the revision note on create even when it is null
            const { revisionNote, ...commonFields } = result.value as ReleaseFormFields;
            if (id) {
                updateRelease({
                    variables: {
                        data: {
                            ...commonFields,
                            // NOTE: null clears the note, undefined would keep the old one
                            revisionNote: revisionNote ?? null,
                            id,
                        },
                    },
                });
            } else {
                createRelease({ variables: { data: commonFields } });
            }
        },
        [validate, onErrorSet, createRelease, updateRelease, id],
    );

    return (
        <Modal
            className={styles.modal}
            heading={id ? 'Edit release' : 'New release'}
            onClose={onClose}
            size="large"
            freeHeight
            footer={(
                <FormActions>
                    <Button
                        name={undefined}
                        onClick={onClose}
                        disabled={loading}
                    >
                        Cancel
                    </Button>
                    <Button
                        name={undefined}
                        variant="primary"
                        disabled={loading}
                        onClick={handleSubmit}
                    >
                        {id ? 'Save' : 'Save draft'}
                    </Button>
                </FormActions>
            )}
        >
            {loading && <Loading absolute />}
            <div className={styles.form}>
                <NonFieldError>
                    {error?.$internal}
                </NonFieldError>
                <Row>
                    <TextInput
                        label="Name *"
                        name="name"
                        value={value.name}
                        onChange={onValueChange}
                        error={error?.fields?.name}
                        disabled={loading}
                        hint="Internal label that identifies the release in lists. Not published."
                    />
                    <TextInput
                        label="Version *"
                        name="version"
                        value={value.version}
                        onChange={onValueChange}
                        error={error?.fields?.version}
                        disabled={loading}
                        hint="Free text, for example 2026 or 2026.1. The changelog publishes this."
                    />
                    <DateInput
                        label="Release date *"
                        name="releaseDate"
                        value={value.releaseDate}
                        onChange={onValueChange}
                        error={error?.fields?.releaseDate}
                        disabled={loading}
                        hint="The date IDMC announces the release."
                    />
                </Row>
                <MarkdownEditor
                    label="Notes *"
                    name="notes"
                    value={value.notes}
                    onChange={onValueChange}
                    error={error?.fields?.notes}
                    disabled={loading}
                    hint="Notes for this release only. The public changelog is built from the notes of every release."
                />
                <TextArea
                    label="Citation *"
                    name="citation"
                    value={value.citation}
                    onChange={onValueChange}
                    error={error?.fields?.citation}
                    disabled={loading}
                    hint={`The exports publish this citation. Recommended: ${generateCitation()}`}
                    actions={(
                        <Button
                            name={undefined}
                            onClick={autoGenerateCitation}
                            disabled={loading}
                            transparent
                            title="Generate Citation"
                        >
                            <IoCalculatorOutline />
                        </Button>
                    )}
                />
                {id && (
                    <TextArea
                        label="Revision note"
                        name="revisionNote"
                        value={value.revisionNote}
                        onChange={onValueChange}
                        error={error?.fields?.revisionNote}
                        disabled={loading}
                        hint="Optional paragraph that introduces the revised figures in the exports."
                    />
                )}
                {!id && (
                    <div>
                        <IoEyeOffOutline />
                        {' '}
                        <strong>Not public yet.</strong>
                        {' A draft stays out of the changelog, the exports and all other public data until a publish run for it succeeds.'}
                    </div>
                )}
            </div>
        </Modal>
    );
}

export default ReleaseFormModal;
