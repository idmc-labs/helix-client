import React, { useCallback, useEffect } from 'react';
import {
    Button,
    NumberInput,
    SelectInput,
} from '@togglecorp/toggle-ui';
import { _cs } from '@togglecorp/fujs';
import {
    gql,
    useQuery,
} from '@apollo/client';
import {
    ObjectSchema,
    useForm,
    createSubmitHandler,
    PartialForm,
    PurgeNull,
} from '@togglecorp/toggle-form';

import NonFieldError from '#components/NonFieldError';
import CountryMultiSelectInput from '#components/selections/CountryMultiSelectInput';
import {
    SaddPopulationListQueryVariables,
    SaddPopulationOptionsQuery,
} from '#generated/types';
import {
    enumKeySelector,
    enumLabelSelector,
    GetEnumOptions,
} from '#utils/common';

import styles from './styles.module.css';

const GET_SADD_POPULATION_OPTIONS = gql`
    query SaddPopulationOptions {
        saddPopulationStatusList: __type(name: "HouseholdSizeStatusEnum") {
            enumValues {
                name
                description
            }
        }
    }
`;

export type SaddPopulationFilterFields = PurgeNull<NonNullable<SaddPopulationListQueryVariables['filters']>>;

type FormSchema = ObjectSchema<PartialForm<SaddPopulationFilterFields>>;
type FormSchemaFields = ReturnType<FormSchema['fields']>;

const schema: FormSchema = {
    fields: (): FormSchemaFields => ({
        countries: [],
        year: [],
        status: [],
    }),
};

interface SaddPopulationFilterProps {
    className?: string;
    initialFilter: SaddPopulationFilterFields;
    currentFilter: SaddPopulationFilterFields;
    onFilterChange: (value: SaddPopulationFilterFields) => void;
}

function SaddPopulationFilter(props: SaddPopulationFilterProps) {
    const {
        className,
        initialFilter,
        currentFilter,
        onFilterChange,
    } = props;

    const {
        pristine,
        value,
        error,
        onValueChange,
        validate,
        onErrorSet,
        onValueSet,
    } = useForm(currentFilter, schema);

    useEffect(
        () => {
            if (initialFilter === currentFilter) {
                onValueSet(initialFilter);
            }
        },
        [currentFilter, initialFilter, onValueSet],
    );

    const {
        data: saddPopulationOptions,
        loading: saddPopulationOptionsLoading,
        error: saddPopulationOptionsError,
    } = useQuery<SaddPopulationOptionsQuery>(GET_SADD_POPULATION_OPTIONS);

    const saddPopulationStatusList = saddPopulationOptions?.saddPopulationStatusList?.enumValues;
    type SaddPopulationStatusOptions = GetEnumOptions<
        typeof saddPopulationStatusList,
        NonNullable<typeof value.status>
    >;

    const onResetFilters = useCallback(
        () => {
            onValueSet(initialFilter);
            onFilterChange(initialFilter);
        },
        [onValueSet, onFilterChange, initialFilter],
    );

    const handleSubmit = useCallback((finalValues: SaddPopulationFilterFields) => {
        onValueSet(finalValues);
        onFilterChange(finalValues);
    }, [onValueSet, onFilterChange]);

    const filterChanged = initialFilter !== value;

    return (
        <form
            className={_cs(className, styles.queryForm)}
            onSubmit={createSubmitHandler(validate, onErrorSet, handleSubmit)}
        >
            <NonFieldError>
                {error?.$internal}
            </NonFieldError>
            <div className={styles.contentContainer}>
                <CountryMultiSelectInput
                    label="Countries"
                    name="countries"
                    value={value.countries}
                    onChange={onValueChange}
                    error={error?.fields?.countries?.$internal}
                />
                <NumberInput
                    className={styles.input}
                    name="year"
                    label="Year"
                    value={value.year}
                    error={error?.fields?.year}
                    onChange={onValueChange}
                />
                <SelectInput
                    className={styles.input}
                    name="status"
                    label="Status"
                    options={saddPopulationStatusList as SaddPopulationStatusOptions}
                    value={value.status}
                    keySelector={enumKeySelector}
                    labelSelector={enumLabelSelector}
                    onChange={onValueChange}
                    error={error?.fields?.status}
                    disabled={saddPopulationOptionsLoading || !!saddPopulationOptionsError}
                    nonClearable
                />
                <div className={styles.formButtons}>
                    <Button
                        name={undefined}
                        onClick={onResetFilters}
                        title="Reset Filters"
                        disabled={!filterChanged}
                    >
                        Reset
                    </Button>
                    <Button
                        name={undefined}
                        type="submit"
                        title="Apply"
                        disabled={pristine}
                        variant="primary"
                    >
                        Apply
                    </Button>
                </div>
            </div>
        </form>
    );
}

export default SaddPopulationFilter;
