import React, { useCallback, useEffect } from 'react';
import {
    Button,
    TextInput,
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
import { IoSearchOutline } from 'react-icons/io5';

import NonFieldError from '#components/NonFieldError';
import CountryMultiSelectInput from '#components/selections/CountryMultiSelectInput';
import {
    HouseholdSizeListQueryVariables,
    HouseholdSizeOptionsQuery,
} from '#generated/types';
import {
    enumKeySelector,
    enumLabelSelector,
    GetEnumOptions,
} from '#utils/common';

import styles from './styles.module.css';

const GET_HOUSEHOLD_SIZE_OPTIONS = gql`
    query HouseholdSizeOptions {
        householdSizeStatusList: __type(name: "HouseholdSizeStatusEnum") {
            enumValues {
                name
                description
            }
        }
    }
`;

type HouseholdSizeFilterFields = NonNullable<HouseholdSizeListQueryVariables['filters']>;
type FormType = PurgeNull<PartialForm<HouseholdSizeFilterFields>>;

type FormSchema = ObjectSchema<FormType>
type FormSchemaFields = ReturnType<FormSchema['fields']>;

const schema: FormSchema = {
    fields: (): FormSchemaFields => ({
        search: [],
        year: [],
        countries: [],
        status: [],
    }),
};

interface HouseholdSizeFilterProps {
    className?: string;
    initialFilter: PartialForm<FormType>;
    currentFilter: PartialForm<FormType>;
    onFilterChange: (value: PartialForm<FormType>) => void;
}

function HouseholdSizeRecordsFilter(props: HouseholdSizeFilterProps) {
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

    // NOTE: Set the form value when initialFilter and currentFilter is changed on parent
    // We cannot only use initialFilter as it will change the form value when
    // currentFilter != initialFilter on mount
    useEffect(
        () => {
            if (initialFilter === currentFilter) {
                onValueSet(initialFilter);
            }
        },
        [currentFilter, initialFilter, onValueSet],
    );

    const {
        data: householdSizeOptions,
        loading: householdSizeOptionsLoading,
        error: householdSizeOptionsError,
    } = useQuery<HouseholdSizeOptionsQuery>(GET_HOUSEHOLD_SIZE_OPTIONS);

    const householdSizeStatusList = householdSizeOptions?.householdSizeStatusList?.enumValues;
    type HouseholdSizeStatusOptions = GetEnumOptions<
        typeof householdSizeStatusList,
        NonNullable<typeof value.status>
    >;

    const onResetFilters = useCallback(
        () => {
            onValueSet(initialFilter);
            onFilterChange(initialFilter);
        },
        [onValueSet, onFilterChange, initialFilter],
    );

    const handleSubmit = useCallback((finalValues: FormType) => {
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
                <TextInput
                    className={styles.input}
                    name="search"
                    label="Search"
                    value={value.search}
                    error={error?.fields?.search}
                    onChange={onValueChange}
                    icons={<IoSearchOutline />}
                    placeholder="Search by country, source or notes"
                />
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
                    options={householdSizeStatusList as HouseholdSizeStatusOptions}
                    value={value.status}
                    keySelector={enumKeySelector}
                    labelSelector={enumLabelSelector}
                    onChange={onValueChange}
                    error={error?.fields?.status}
                    disabled={householdSizeOptionsLoading || !!householdSizeOptionsError}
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

export default HouseholdSizeRecordsFilter;
