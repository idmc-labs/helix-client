import React, { useContext, useCallback } from 'react';
import {
    Button,
    DateInput,
    Modal,
    TextArea,
    TextInput,
} from '@togglecorp/toggle-ui';
import { IoCalculatorOutline } from 'react-icons/io5';
import {
    useForm,
    removeNull,
    createSubmitHandler,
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

export const UPDATE_GIDD_RELEASE = gql`
    mutation UpdateGiddRelease($data: GiddReleaseUpdateInputType!) {
        updateGiddRelease(data: $data) {
            ok
            errors
            result {
                id
                name
            }
        }
    }
`;

type ReleaseFormFields = CreateGiddReleaseMutationVariables['data'];
type FormType = PurgeNull<PartialForm<ReleaseFormFields>>;

type FormSchema = ObjectSchema<FormType>;
type FormSchemaFields = ReturnType<FormSchema['fields']>;

const versionPlaceholder = '[version]';
const releaseDatePlaceholder = '[release date]';

function citationPlaceholderCondition(citation: string | null | undefined) {
    return citation?.includes(versionPlaceholder) || citation?.includes(releaseDatePlaceholder)
        ? `Replace ${versionPlaceholder} and ${releaseDatePlaceholder} before saving`
        : undefined;
}

const schema: FormSchema = {
    fields: (): FormSchemaFields => ({
        name: [requiredStringCondition],
        version: [requiredStringCondition],
        releaseDate: [requiredCondition],
        notes: [requiredStringCondition],
        citation: [requiredStringCondition, citationPlaceholderCondition],
    }),
};

function generateCitation(version: string | undefined, releaseDate: string | undefined) {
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
    id?: string;
    readOnly?: boolean;
    onClose: () => void;
    onSuccess: () => void;
}

function ReleaseFormModal(props: Props) {
    const {
        id,
        readOnly,
        onClose,
        onSuccess,
    } = props;

    const {
        pristine,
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

    const {
        data: releaseData,
        loading: releaseLoading,
        error: releaseError,
    } = useQuery<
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

    const saving = createLoading || updateLoading;
    const loading = releaseLoading || saving;
    const loadFailed = !!releaseError || (!!releaseData && !releaseData.giddRelease);
    const disabled = loading || loadFailed;

    const autoGenerateCitation = useCallback(
        () => onValueChange(
            generateCitation(value.version, value.releaseDate),
            'citation' as const,
        ),
        [onValueChange, value.version, value.releaseDate],
    );

    const handleSubmit = useCallback(
        (finalValues: FormType) => {
            const releaseFields = finalValues as ReleaseFormFields;
            if (id) {
                updateRelease({
                    variables: {
                        data: {
                            ...releaseFields,
                            id,
                        },
                    },
                });
            } else {
                createRelease({ variables: { data: releaseFields } });
            }
        },
        [createRelease, updateRelease, id],
    );

    let heading = id ? 'Edit Release' : 'Add Release';
    if (readOnly) {
        heading = 'Release Details';
    }

    return (
        <Modal
            heading={heading}
            onClose={onClose}
            closeButtonHidden={saving}
            size="large"
            freeHeight
        >
            <form
                className={styles.form}
                onSubmit={createSubmitHandler(validate, onErrorSet, handleSubmit)}
            >
                {loading && <Loading absolute />}
                <NonFieldError>
                    {loadFailed
                        ? 'Could not load the release. Close this form and try again.'
                        : error?.$internal}
                </NonFieldError>
                <Row>
                    <TextInput
                        label="Name *"
                        name="name"
                        value={value.name}
                        onChange={onValueChange}
                        error={error?.fields?.name}
                        disabled={disabled}
                        readOnly={readOnly}
                    />
                    <TextInput
                        label="Version *"
                        name="version"
                        value={value.version}
                        onChange={onValueChange}
                        error={error?.fields?.version}
                        disabled={disabled}
                        readOnly={readOnly}
                    />
                    <DateInput
                        label="Release Date *"
                        name="releaseDate"
                        value={value.releaseDate}
                        onChange={onValueChange}
                        error={error?.fields?.releaseDate}
                        disabled={disabled}
                        readOnly={readOnly}
                    />
                </Row>
                <MarkdownEditor
                    label="Notes *"
                    name="notes"
                    value={value.notes}
                    onChange={onValueChange}
                    error={error?.fields?.notes}
                    disabled={disabled}
                    readOnly={readOnly}
                />
                <TextArea
                    label="Citation *"
                    name="citation"
                    value={value.citation}
                    onChange={onValueChange}
                    error={error?.fields?.citation}
                    disabled={disabled}
                    hint={readOnly ? undefined : generateCitation(value.version, value.releaseDate)}
                    readOnly={readOnly}
                    actions={!readOnly && (
                        <Button
                            name={undefined}
                            onClick={autoGenerateCitation}
                            disabled={disabled}
                            transparent
                            title="Generate Citation"
                        >
                            <IoCalculatorOutline />
                        </Button>
                    )}
                />
                {!id && (
                    <div>
                        This release stays a draft, and is not public, until it is published.
                    </div>
                )}
                <FormActions>
                    <Button
                        name={undefined}
                        onClick={onClose}
                        disabled={saving}
                    >
                        {readOnly ? 'Close' : 'Cancel'}
                    </Button>
                    {!readOnly && (
                        <Button
                            type="submit"
                            name={undefined}
                            variant="primary"
                            disabled={disabled || pristine}
                        >
                            Submit
                        </Button>
                    )}
                </FormActions>
            </form>
        </Modal>
    );
}

export default ReleaseFormModal;
