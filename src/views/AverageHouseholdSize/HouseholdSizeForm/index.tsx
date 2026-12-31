import React, { useCallback, useContext, useState } from 'react';
import {
    Button,
    DateInput,
    Modal,
    NumberInput,
    TextArea,
    TextInput,
} from '@togglecorp/toggle-ui';
import {
    gql,
    useMutation,
    useQuery,
} from '@apollo/client';
import {
    ObjectSchema,
    PartialForm,
    PurgeNull,
    useForm,
    createSubmitHandler,
    removeNull,
    requiredCondition,
    integerCondition,
    greaterThanCondition,
    requiredStringCondition,
} from '@togglecorp/toggle-form';
import { isDefined } from '@togglecorp/fujs';

import FormActions from '#components/FormActions';
import NonFieldError from '#components/NonFieldError';
import NotificationContext from '#components/NotificationContext';
import Row from '#components/Row';
import { transformToFormError } from '#utils/errorTransform';
import { urlConditionWithProtocolCheck } from '#utils/common';
import {
    CreateHouseholdSizeMutation,
    CreateHouseholdSizeMutationVariables,
    HouseholdSizeFigureCountQuery,
    HouseholdSizeFigureCountQueryVariables,
    HouseholdSizeListQuery,
} from '#generated/types';

import AffectedFiguresModal from './AffectedFiguresModal';
import styles from './styles.module.css';

const HOUSEHOLD_SIZE_FIGURE_COUNT = gql`
    query HouseholdSizeFigureCount($householdSizeId: ID!) {
        figureList(filters: { householdSizeId: $householdSizeId }, pageSize: 1) {
            totalCount
        }
    }
`;

const CREATE_HOUSEHOLD_SIZE = gql`
    mutation CreateHouseholdSize($data: HouseholdSizeCreateInputType!) {
        createHouseholdSize(data: $data) {
            errors
            ok
            result {
                id
            }
        }
    }
`;

type HouseholdSizeRecord = Pick<
    NonNullable<NonNullable<HouseholdSizeListQuery['householdSizeList']>['results']>[number],
    'id' | 'country' | 'year' | 'size' | 'dataSourceCategory' | 'source' | 'sourceLink' | 'referenceDate' | 'notes'
>;

type HouseholdSizeFormFields = CreateHouseholdSizeMutationVariables['data'];
type FormType = PurgeNull<PartialForm<HouseholdSizeFormFields>>;

type FormSchema = ObjectSchema<FormType>;
type FormSchemaFields = ReturnType<FormSchema['fields']>;

const schema: FormSchema = {
    fields: (): FormSchemaFields => ({
        country: [requiredCondition],
        year: [requiredCondition, integerCondition, greaterThanCondition(0)],
        size: [requiredCondition, greaterThanCondition(0)],
        dataSourceCategory: [requiredStringCondition],
        source: [requiredStringCondition],
        sourceLink: [urlConditionWithProtocolCheck],
        referenceDate: [],
        notes: [],
    }),
};

interface HouseholdSizeFormProps {
    householdSize: HouseholdSizeRecord;
    onFormCancel: () => void;
    onFormSave: () => void;
}

function HouseholdSizeForm(props: HouseholdSizeFormProps) {
    const {
        householdSize,
        onFormCancel,
        onFormSave,
    } = props;

    const {
        notify,
        notifyGQLError,
    } = useContext(NotificationContext);

    const initialFormValues: PartialForm<FormType> = removeNull({
        country: householdSize.country.id,
        year: householdSize.year,
        size: householdSize.size,
        dataSourceCategory: householdSize.dataSourceCategory,
        source: householdSize.source,
        sourceLink: householdSize.sourceLink,
        referenceDate: householdSize.referenceDate,
        notes: householdSize.notes,
    });

    const {
        pristine,
        value,
        error,
        onValueChange,
        validate,
        onErrorSet,
    } = useForm(initialFormValues, schema);

    const [pendingValues, setPendingValues] = useState<PartialForm<FormType>>();

    const {
        data: affectedFiguresData,
        error: affectedFiguresError,
    } = useQuery<HouseholdSizeFigureCountQuery, HouseholdSizeFigureCountQueryVariables>(
        HOUSEHOLD_SIZE_FIGURE_COUNT,
        { variables: { householdSizeId: householdSize.id } },
    );
    const affectedFiguresCount = affectedFiguresData?.figureList?.totalCount;

    const [
        createHouseholdSize,
        { loading: createLoading },
    ] = useMutation<CreateHouseholdSizeMutation, CreateHouseholdSizeMutationVariables>(
        CREATE_HOUSEHOLD_SIZE,
        {
            onCompleted: (response) => {
                const { createHouseholdSize: createHouseholdSizeRes } = response;
                if (!createHouseholdSizeRes) {
                    setPendingValues(undefined);
                    return;
                }
                const { errors, result } = createHouseholdSizeRes;
                if (errors) {
                    const formError = transformToFormError(removeNull(errors));
                    notifyGQLError(errors);
                    onErrorSet(formError);
                    setPendingValues(undefined);
                }
                if (result) {
                    notify({
                        children: 'AHHS value updated successfully!',
                        variant: 'success',
                    });
                    onFormSave();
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
                setPendingValues(undefined);
            },
        },
    );

    const noAffectedFigures = affectedFiguresCount === 0;

    const save = useCallback(
        (data: PartialForm<FormType>) => createHouseholdSize({
            variables: { data } as CreateHouseholdSizeMutationVariables,
        }),
        [createHouseholdSize],
    );

    const handleSubmit = useCallback(
        (finalValues: PartialForm<FormType>) => {
            // NOTE: figures only need a review when the size changes
            if (noAffectedFigures || finalValues.size === householdSize.size) {
                save(finalValues);
                return;
            }
            setPendingValues(finalValues);
        },
        [noAffectedFigures, save, householdSize.size],
    );

    const handleBack = useCallback(
        () => {
            if (!createLoading) {
                setPendingValues(undefined);
            }
        },
        [createLoading],
    );

    const handleContinue = useCallback(
        () => {
            if (pendingValues) {
                save(pendingValues);
            }
        },
        [save, pendingValues],
    );

    // NOTE: only one modal is shown at a time; form state lives in this
    // component, so it is kept while the review step is open
    if (pendingValues) {
        return (
            <AffectedFiguresModal
                householdSizeId={householdSize.id}
                affectedFiguresCount={affectedFiguresCount ?? 0}
                countryName={householdSize.country.name}
                year={householdSize.year}
                currentSize={householdSize.size}
                newSize={pendingValues.size}
                disabled={createLoading}
                onClose={handleBack}
                onContinue={handleContinue}
            />
        );
    }

    return (
        <Modal
            onClose={onFormCancel}
            heading="Edit AHHS"
            size="medium"
            freeHeight
        >
            <form
                className={styles.form}
                onSubmit={createSubmitHandler(validate, onErrorSet, handleSubmit)}
            >
                <NonFieldError>
                    {error?.$internal}
                </NonFieldError>
                <Row>
                    <TextInput
                        label="Country"
                        name="countryName"
                        value={householdSize.country.name}
                        readOnly
                    />
                    <TextInput
                        label="Year"
                        name="yearDisplay"
                        value={String(householdSize.year)}
                        readOnly
                    />
                </Row>
                <Row>
                    <NumberInput
                        label="AHHS *"
                        name="size"
                        value={value.size}
                        onChange={onValueChange}
                        error={error?.fields?.size}
                        disabled={createLoading}
                        autoFocus
                    />
                    <DateInput
                        label="Reference Date"
                        name="referenceDate"
                        value={value.referenceDate}
                        onChange={onValueChange}
                        error={error?.fields?.referenceDate}
                        disabled={createLoading}
                    />
                </Row>
                <Row>
                    <TextInput
                        label="Data Source Category *"
                        name="dataSourceCategory"
                        value={value.dataSourceCategory}
                        onChange={onValueChange}
                        error={error?.fields?.dataSourceCategory}
                        disabled={createLoading}
                    />
                    <TextInput
                        label="Source *"
                        name="source"
                        value={value.source}
                        onChange={onValueChange}
                        error={error?.fields?.source}
                        disabled={createLoading}
                    />
                </Row>
                <TextInput
                    label="Source Link"
                    name="sourceLink"
                    value={value.sourceLink}
                    onChange={onValueChange}
                    error={error?.fields?.sourceLink}
                    disabled={createLoading}
                />
                <TextArea
                    label="Notes"
                    name="notes"
                    value={value.notes}
                    onChange={onValueChange}
                    error={error?.fields?.notes}
                    disabled={createLoading}
                />
                {affectedFiguresError && (
                    <NonFieldError>
                        Could not load affected figures. Close this form and try again.
                    </NonFieldError>
                )}
                <FormActions>
                    <Button
                        name={undefined}
                        onClick={onFormCancel}
                        disabled={createLoading}
                    >
                        Cancel
                    </Button>
                    <Button
                        type="submit"
                        name={undefined}
                        variant="primary"
                        disabled={
                            createLoading
                            || pristine
                            || !isDefined(affectedFiguresCount)
                        }
                    >
                        Submit
                    </Button>
                </FormActions>
            </form>
        </Modal>
    );
}

export default HouseholdSizeForm;
