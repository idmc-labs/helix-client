import React, { useContext, useCallback } from 'react';
import {
    Button,
    DateInput,
    Modal,
    TextInput,
} from '@togglecorp/toggle-ui';
import {
    useForm,
    removeNull,
    ObjectSchema,
    requiredStringCondition,
    requiredCondition,
    PartialForm,
    PurgeNull,
} from '@togglecorp/toggle-form';
import { gql, useMutation } from '@apollo/client';
import { _cs, formatDateToString } from '@togglecorp/fujs';

import NonFieldError from '#components/NonFieldError';
import Loading from '#components/Loading';
import MarkdownEditor from '#components/MarkdownEditor';
import NotificationContext from '#components/NotificationContext';
import { transformToFormError } from '#utils/errorTransform';
import {
    CreateGiddReleaseMutation,
    CreateGiddReleaseMutationVariables,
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

const defaultFormValues: PartialForm<FormType> = {
    releaseDate: formatDateToString(new Date(), 'yyyy-MM-dd'),
};

interface Props {
    className?: string;
    onClose: () => void;
    onSuccess?: () => void;
}

function NewReleaseModal(props: Props) {
    const {
        className,
        onClose,
        onSuccess,
    } = props;

    const {
        value,
        error,
        onValueChange,
        validate,
        onErrorSet,
    } = useForm(defaultFormValues, schema);

    const {
        notify,
        notifyGQLError,
    } = useContext(NotificationContext);

    const [
        createRelease,
        { loading },
    ] = useMutation<CreateGiddReleaseMutation, CreateGiddReleaseMutationVariables>(
        CREATE_GIDD_RELEASE,
        {
            onCompleted: (response) => {
                const res = response.createGiddRelease;
                if (!res) {
                    return;
                }
                if (res.errors) {
                    onErrorSet(transformToFormError(removeNull(res.errors)));
                    notifyGQLError(res.errors);
                }
                if (res.ok && res.result) {
                    notify({
                        children: `Draft release "${res.result.name}" created!`,
                        variant: 'success',
                    });
                    if (onSuccess) {
                        onSuccess();
                    }
                    onClose();
                }
            },
            onError: (err) => {
                notify({
                    children: err.message,
                    variant: 'error',
                });
                onErrorSet({ $internal: err.message });
            },
        },
    );

    const handleSubmit = useCallback(
        () => {
            const result = validate();
            onErrorSet(result.error);
            if (!result.errored) {
                createRelease({
                    variables: { data: result.value as ReleaseFormFields },
                });
            }
        },
        [validate, onErrorSet, createRelease],
    );

    return (
        <Modal
            className={_cs(className, styles.modal)}
            heading="New Release"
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
                        Create draft release
                    </Button>
                </>
            )}
        >
            {loading && <Loading absolute />}
            <div className={styles.form}>
                <NonFieldError>
                    {error?.$internal}
                </NonFieldError>
                <div className={styles.row}>
                    <TextInput
                        label="Name *"
                        name="name"
                        value={value.name}
                        onChange={onValueChange}
                        error={error?.fields?.name}
                        disabled={loading}
                    />
                    <TextInput
                        label="Version *"
                        name="version"
                        value={value.version}
                        onChange={onValueChange}
                        error={error?.fields?.version}
                        disabled={loading}
                    />
                    <DateInput
                        label="Release date *"
                        name="releaseDate"
                        value={value.releaseDate}
                        onChange={onValueChange}
                        error={error?.fields?.releaseDate}
                        disabled={loading}
                    />
                </div>
                <MarkdownEditor
                    label="Notes *"
                    name="notes"
                    value={value.notes}
                    onChange={onValueChange}
                    error={error?.fields?.notes}
                    disabled={loading}
                />
                <MarkdownEditor
                    label="Citation"
                    name="citation"
                    value={value.citation}
                    onChange={onValueChange}
                    error={error?.fields?.citation}
                    disabled={loading}
                />
            </div>
        </Modal>
    );
}

export default NewReleaseModal;
