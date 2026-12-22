import React, { useCallback, useContext, useMemo, useState } from 'react';
import {
    Button,
    DateInput,
    Modal,
    NumberInput,
    SortContext,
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
import NonFieldWarning from '#components/NonFieldWarning';
import NotificationContext from '#components/NotificationContext';
import Loading from '#components/Loading';
import Row from '#components/Row';
import useFigureTable, { FIGURE_LIST } from '#components/rawTables/useFigureTable';
import useFilterState from '#hooks/useFilterState';
import { transformToFormError } from '#utils/errorTransform';
import { urlConditionWithProtocolCheck } from '#utils/common';
import {
    CreateHouseholdSizeMutation,
    CreateHouseholdSizeMutationVariables,
    ExtractionFigureListQuery,
    ExtractionFigureListQueryVariables,
    HouseholdSizeListQuery,
} from '#generated/types';

import styles from './styles.module.css';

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

const hiddenColumns = ['country' as const, 'select' as const, 'action' as const];

interface AffectedFiguresModalProps {
    householdSizeId: string;
    affectedFiguresCount: number;
    countryName: string;
    year: number;
    currentSize: number;
    newSize: number | undefined;
    disabled: boolean;
    onClose: () => void;
    onContinue: () => void;
}

function AffectedFiguresModal(props: AffectedFiguresModalProps) {
    const {
        householdSizeId,
        affectedFiguresCount,
        countryName,
        year,
        currentSize,
        newSize,
        disabled,
        onClose,
        onContinue,
    } = props;

    const {
        page,
        rawPage,
        setPage,
        ordering,
        sortState,
        pageSize,
        rawPageSize,
        setPageSize,
    } = useFilterState<NonNullable<ExtractionFigureListQueryVariables['filters']>>({
        filter: {},
        ordering: {
            name: 'household_size',
            direction: 'asc',
        },
    });

    const variables = useMemo(
        (): ExtractionFigureListQueryVariables => ({
            ordering,
            page,
            pageSize,
            filters: { householdSizeId },
        }),
        [ordering, page, pageSize, householdSizeId],
    );

    const {
        table,
        pager,
        exportButton,
    } = useFigureTable({
        filters: variables,
        hiddenColumns,
        page: rawPage,
        pageSize: rawPageSize,
        onPageChange: setPage,
        onPageSizeChange: setPageSize,
        openLinksInNewTab: true,
    });

    return (
        <Modal
            heading="Review impact"
            onClose={onClose}
            size="cover"
            footer={(
                <FormActions>
                    <Button
                        name={undefined}
                        onClick={onClose}
                        disabled={disabled}
                    >
                        Back
                    </Button>
                    <Button
                        name={undefined}
                        variant="primary"
                        onClick={onContinue}
                        disabled={disabled}
                    >
                        Save AHHS
                    </Button>
                </FormActions>
            )}
        >
            <div className={styles.form}>
                {disabled && <Loading absolute />}
                <NonFieldWarning className={styles.impactNotice}>
                    <p>
                        {`${affectedFiguresCount} figures use the ${countryName} ${year} household size. Saving changes it from ${currentSize} to ${newSize}.`}
                    </p>
                    <p>
                        {`Each figure keeps its own household size, so saving won't change these figures. Sort by Household Size to see which use ${currentSize}.`}
                    </p>
                </NonFieldWarning>
                <FormActions>
                    {exportButton}
                </FormActions>
                {/* NOTE: table must stay rendered, it triggers the figure query on mount */}
                <div className={styles.tableContainer}>
                    <SortContext.Provider value={sortState}>
                        {table}
                    </SortContext.Provider>
                </div>
                {pager}
            </div>
        </Modal>
    );
}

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

    // NOTE: only used for the affected count
    const {
        data: affectedFiguresData,
        loading: affectedFiguresLoading,
    } = useQuery<ExtractionFigureListQuery, ExtractionFigureListQueryVariables>(
        FIGURE_LIST,
        {
            variables: {
                pageSize: 1,
                filters: { householdSizeId: householdSize.id },
            },
        },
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
            if (noAffectedFigures) {
                // NOTE: nothing to review, save directly
                save(finalValues);
                return;
            }
            setPendingValues(finalValues);
        },
        [noAffectedFigures, save],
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
                {isDefined(affectedFiguresCount) && (
                    <NonFieldWarning className={styles.impactNotice}>
                        {noAffectedFigures
                            ? 'No figures affected.'
                            : `${affectedFiguresCount} figures use ${householdSize.country.name} ${householdSize.year}. You'll review the impact before saving.`}
                    </NonFieldWarning>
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
                        disabled={createLoading || pristine || affectedFiguresLoading}
                    >
                        {noAffectedFigures ? 'Save AHHS' : 'Review impact'}
                    </Button>
                </FormActions>
            </form>
        </Modal>
    );
}

export default HouseholdSizeForm;
