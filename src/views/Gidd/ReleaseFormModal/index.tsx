import React, { useContext, useCallback } from 'react';
import {
    Button,
    DateInput,
    Modal,
    TextArea,
    TextInput,
} from '@togglecorp/toggle-ui';
import { IoRefreshOutline, IoEyeOffOutline } from 'react-icons/io5';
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
import { _cs, formatDateToString } from '@togglecorp/fujs';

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

type ReleaseFormFields = CreateGiddReleaseMutationVariables['data'];
type FormType = PurgeNull<PartialForm<ReleaseFormFields>>;

type FormSchema = ObjectSchema<FormType>;
type FormSchemaFields = ReturnType<FormSchema['fields']>;

// NOTE: isVisibleInGidd is not part of the form; a release stays hidden
// until it is published
const schema: FormSchema = {
    fields: (): FormSchemaFields => ({
        name: [requiredStringCondition],
        version: [requiredStringCondition],
        releaseDate: [requiredCondition],
        notes: [requiredStringCondition],
        citation: [],
    }),
};

// NOTE: shown and saved while the citation field is left empty, so it
// follows the version and release date until the user edits it
function getDefaultCitation(version: string | undefined, releaseDate: string | undefined) {
    const date = releaseDate
        ? getDateFromDateString(releaseDate).toLocaleDateString(
            'en-GB',
            { day: 'numeric', month: 'long', year: 'numeric' },
        )
        : '[release date]';
    return `Internal Displacement Monitoring Centre (IDMC). Global Internal Displacement Database, version ${version || '[version]'}, released ${date}.`;
}

const defaultFormValues: PartialForm<FormType> = {
    releaseDate: formatDateToString(new Date(), 'yyyy-MM-dd'),
};

interface Props {
    className?: string;
    // NOTE: create a new draft release when id is not set
    id?: string;
    onClose: () => void;
    onSuccess?: () => void;
}

function ReleaseFormModal(props: Props) {
    const {
        className,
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
                    citation: release.citation ?? undefined,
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
                if (onSuccess) {
                    onSuccess();
                }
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

    const defaultCitation = getDefaultCitation(value.version, value.releaseDate);

    const handleCitationReset = useCallback(
        () => onValueChange(undefined, 'citation' as const),
        [onValueChange],
    );

    const handleSubmit = useCallback(
        () => {
            const result = validate();
            onErrorSet(result.error);
            if (result.errored) {
                return;
            }
            const data = {
                ...result.value,
                citation: result.value?.citation ?? defaultCitation,
            } as ReleaseFormFields;
            if (id) {
                updateRelease({ variables: { data: { ...data, id } } });
            } else {
                createRelease({ variables: { data } });
            }
        },
        [validate, onErrorSet, createRelease, updateRelease, id, defaultCitation],
    );

    return (
        <Modal
            className={_cs(className, styles.modal)}
            heading={id ? 'Edit release' : 'New release'}
            onClose={onClose}
            size="large"
            freeHeight
            footerClassName={styles.footer}
            footer={(
                <>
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
                </>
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
                    value={value.citation ?? defaultCitation}
                    onChange={onValueChange}
                    error={error?.fields?.citation}
                    disabled={loading}
                    hint="Filled from the version and release date. Edit it to use different wording. The exports publish this citation."
                    actions={(
                        <Button
                            name={undefined}
                            onClick={handleCitationReset}
                            disabled={loading || !value.citation}
                            icons={<IoRefreshOutline />}
                            transparent
                        >
                            Reset to default
                        </Button>
                    )}
                />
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
