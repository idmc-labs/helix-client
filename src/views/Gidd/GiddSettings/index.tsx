import React, { useContext, useCallback } from 'react';
import { _cs } from '@togglecorp/fujs';
import {
    NumberInput,
    Button,
    Modal,
} from '@togglecorp/toggle-ui';
import {
    useForm,
    removeNull,
    ObjectSchema,
    requiredCondition,
    PartialForm,
    PurgeNull,
    integerCondition,
    greaterThanOrEqualToCondition,
} from '@togglecorp/toggle-form';

import {
    gql,
    useMutation,
    useQuery,
} from '@apollo/client';

import FormActions from '#components/FormActions';
import NonFieldError from '#components/NonFieldError';
import Loading from '#components/Loading';
import NotificationContext from '#components/NotificationContext';
import DomainContext from '#components/DomainContext';
import useModalState from '#hooks/useModalState';

import { transformToFormError } from '#utils/errorTransform';

import {
    ReleaseMetaDataQuery,
    UpdateReleaseMetaDataMutation,
    UpdateReleaseMetaDataMutationVariables,
} from '#generated/types';

import styles from './styles.module.css';

const UPDATE_RELEASE_METADATA = gql`
    mutation UpdateReleaseMetaData($data: ReleaseMetadataInputType!) {
        giddUpdateReleaseMetaData(data: $data) {
            ok
            result {
                releaseYear
                preReleaseYear
                id
            }
            errors
        }
    }
`;

const RELEASE_METADATA = gql`
    query ReleaseMetaData {
        giddReleaseMetaData {
            id
            releaseYear
            preReleaseYear
        }
    }
`;

type ReleaseMetaDataFormFields = UpdateReleaseMetaDataMutationVariables['data'];
type FormType = PurgeNull<PartialForm<ReleaseMetaDataFormFields>>;

type FormSchema = ObjectSchema<FormType>
type FormSchemaFields = ReturnType<FormSchema['fields']>;

const schema: FormSchema = {
    fields: (): FormSchemaFields => ({
        releaseYear: [requiredCondition, integerCondition, greaterThanOrEqualToCondition(2008)],
        preReleaseYear: [requiredCondition, integerCondition, greaterThanOrEqualToCondition(2008)],
    }),
};

const defaultFormValues: PartialForm<FormType> = {};

interface GiddSettingsProps {
    className?: string;
}

function GiddSettings(props: GiddSettingsProps) {
    const {
        className,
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

    const { user } = useContext(DomainContext);
    const giddPermission = user?.permissions?.gidd;

    const {
        notify,
        notifyGQLError,
    } = useContext(NotificationContext);

    const [modalShown, , showModal, hideModal] = useModalState();

    const {
        data: releaseMetadataData,
        loading: releaseMetadataLoading,
        error: releaseMetadataError,
    } = useQuery<ReleaseMetaDataQuery>(RELEASE_METADATA);

    const releaseMetadata = releaseMetadataData?.giddReleaseMetaData;

    const [
        updateReleaseMetaData,
        { loading: updateLoading },
    ] = useMutation<UpdateReleaseMetaDataMutation, UpdateReleaseMetaDataMutationVariables>(
        UPDATE_RELEASE_METADATA,
        {
            onCompleted: (response) => {
                const { giddUpdateReleaseMetaData: giddUpdateReleaseMetaDataRes } = response;
                if (!giddUpdateReleaseMetaDataRes) {
                    return;
                }
                const { errors, result } = giddUpdateReleaseMetaDataRes;
                if (errors) {
                    const formError = transformToFormError(removeNull(errors));
                    onErrorSet(formError);
                    notifyGQLError(errors);
                }
                if (result) {
                    notify({
                        children: 'GIDD settings updated successfully!',
                        variant: 'success',
                    });
                    // NOTE: the header values update from the Apollo cache
                    hideModal();
                }
            },
            onError: (errors) => {
                notify({
                    children: errors.message,
                    variant: 'error',
                });
                onErrorSet({
                    $internal: errors.message,
                });
            },
        },
    );

    // NOTE: the form starts from the saved values every time it opens,
    // so edits that were cancelled are dropped
    const handleModalOpen = useCallback(
        () => {
            onValueSet(releaseMetadata ? removeNull(releaseMetadata) : defaultFormValues);
            onErrorSet(undefined);
            showModal();
        },
        [releaseMetadata, onValueSet, onErrorSet, showModal],
    );

    const handleSubmit = useCallback(
        () => {
            const result = validate();
            onErrorSet(result.error);
            if (result.errored) {
                return;
            }
            updateReleaseMetaData({
                variables: {
                    data: result.value as ReleaseMetaDataFormFields,
                },
            });
        },
        [validate, onErrorSet, updateReleaseMetaData],
    );

    const canUpdate = !!giddPermission?.update_release_meta_data;

    return (
        <div className={_cs(className, styles.giddSettings)}>
            <div className={styles.year}>
                Release year
                <strong>{releaseMetadata?.releaseYear ?? '-'}</strong>
            </div>
            <div className={styles.year}>
                Pre-release year
                <strong>{releaseMetadata?.preReleaseYear ?? '-'}</strong>
            </div>
            {canUpdate && (
                <Button
                    name={undefined}
                    onClick={handleModalOpen}
                    disabled={releaseMetadataLoading || !!releaseMetadataError}
                >
                    Update GIDD settings
                </Button>
            )}
            {modalShown && (
                <Modal
                    heading="Update GIDD settings"
                    onClose={hideModal}
                    size="small"
                    freeHeight
                    footer={(
                        <FormActions>
                            <Button
                                name={undefined}
                                onClick={hideModal}
                                disabled={updateLoading}
                            >
                                Cancel
                            </Button>
                            <Button
                                name={undefined}
                                variant="primary"
                                onClick={handleSubmit}
                                disabled={updateLoading || pristine}
                            >
                                Save
                            </Button>
                        </FormActions>
                    )}
                >
                    {updateLoading && <Loading absolute />}
                    <div className={styles.form}>
                        <NonFieldError>
                            {error?.$internal}
                        </NonFieldError>
                        <NumberInput
                            label="Release Year *"
                            value={value.releaseYear}
                            onChange={onValueChange}
                            name="releaseYear"
                            error={error?.fields?.releaseYear}
                            disabled={updateLoading}
                        />
                        <NumberInput
                            label="Pre-release Year *"
                            value={value.preReleaseYear}
                            onChange={onValueChange}
                            name="preReleaseYear"
                            error={error?.fields?.preReleaseYear}
                            disabled={updateLoading}
                        />
                    </div>
                </Modal>
            )}
        </div>
    );
}

export default GiddSettings;
