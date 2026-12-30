import React, { useCallback, useEffect } from 'react';
import { TextInput, Button, MultiSelectInput } from '@togglecorp/toggle-ui';
import { _cs } from '@togglecorp/fujs';
import {
    gql,
    useQuery,
} from '@apollo/client';
import {
    ObjectSchema,
    useForm,
    createSubmitHandler,
    arrayCondition,
} from '@togglecorp/toggle-form';
import {
    IoSearchOutline,
} from 'react-icons/io5';

import CountryMultiSelectInput from '#components/selections/CountryMultiSelectInput';
import NonFieldError from '#components/NonFieldError';

import { PartialForm, PurgeNull } from '#types';
import {
    OrganizationsListQueryVariables,
    OrganizationOptionsQuery,
} from '#generated/types';
import {
    basicEntityKeySelector,
    basicEntityLabelSelector,
    enumKeySelector,
    enumLabelSelector,
} from '#utils/common';
import styles from './styles.module.css';

const GET_ORGANIZATION_OPTIONS = gql`
    query OrganizationOptions {
        organizationKindList(pageSize: 100) {
            results {
                id
                name
                sourceType {
                    id
                    name
                    levelDisplay
                }
            }
        }
        organizationCategoryList: __type(name: "ORGANIZATION_CATEGORY") {
            enumValues {
                name
                description
            }
        }
        classificationList: __type(name: "SOURCE_TYPE_CLASSIFICATION") {
            enumValues {
                name
                description
            }
        }
    }
`;

type OrganizationKindOption = NonNullable<NonNullable<OrganizationOptionsQuery['organizationKindList']>['results']>[number];

const organizationKindGroupKeySelector = (kind: OrganizationKindOption) => (
    kind.sourceType.id
);
const organizationKindGroupLabelSelector = (kind: OrganizationKindOption) => (
    kind.sourceType.levelDisplay
        ? `${kind.sourceType.name} (${kind.sourceType.levelDisplay})`
        : kind.sourceType.name
);

type OrganizationFilterFields = NonNullable<OrganizationsListQueryVariables['filters']>;
type FormType = PurgeNull<PartialForm<OrganizationFilterFields>>;

type FormSchema = ObjectSchema<FormType>
type FormSchemaFields = ReturnType<FormSchema['fields']>;

const schema: FormSchema = {
    fields: (): FormSchemaFields => ({
        search: [],
        countries: [arrayCondition],
        organizationKinds: [arrayCondition],
        sourceTypeClassifications: [arrayCondition],
        categories: [arrayCondition],
    }),
};

interface OrganizationFilterProps {
    className?: string;
    initialFilter: PartialForm<FormType>;
    currentFilter: PartialForm<FormType>;
    onFilterChange: (value: PartialForm<FormType>) => void;
}

function OrganizationFilter(props: OrganizationFilterProps) {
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
        data: organizationOptions,
        loading: organizationOptionsLoading,
        error: organizationOptionsError,
    } = useQuery<OrganizationOptionsQuery>(GET_ORGANIZATION_OPTIONS);

    const organizationKindList = organizationOptions?.organizationKindList?.results;
    const organizationCategoryList = organizationOptions?.organizationCategoryList?.enumValues;
    const classificationList = organizationOptions?.classificationList?.enumValues;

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
                    icons={<IoSearchOutline />}
                    label="Search"
                    name="search"
                    placeholder="Search by name or country"
                    value={value.search}
                    onChange={onValueChange}
                    error={error?.fields?.search}
                />
                <CountryMultiSelectInput
                    className={styles.input}
                    label="Countries"
                    name="countries"
                    value={value.countries}
                    onChange={onValueChange}
                    error={error?.fields?.countries?.$internal}
                />
                <MultiSelectInput
                    className={styles.input}
                    label="Organization Types"
                    name="organizationKinds"
                    options={organizationKindList}
                    value={value.organizationKinds}
                    keySelector={basicEntityKeySelector}
                    labelSelector={basicEntityLabelSelector}
                    onChange={onValueChange}
                    error={error?.fields?.organizationKinds?.$internal}
                    disabled={organizationOptionsLoading || !!organizationOptionsError}
                    groupKeySelector={organizationKindGroupKeySelector}
                    groupLabelSelector={organizationKindGroupLabelSelector}
                    grouped
                />
                <MultiSelectInput
                    className={styles.input}
                    label="Classifications"
                    name="sourceTypeClassifications"
                    options={classificationList}
                    value={value.sourceTypeClassifications}
                    keySelector={enumKeySelector}
                    labelSelector={enumLabelSelector}
                    onChange={onValueChange}
                    error={error?.fields?.sourceTypeClassifications?.$internal}
                    disabled={organizationOptionsLoading || !!organizationOptionsError}
                />
                <MultiSelectInput
                    className={styles.input}
                    label="Geographical Coverages"
                    name="categories"
                    options={organizationCategoryList}
                    value={value.categories}
                    keySelector={enumKeySelector}
                    labelSelector={enumLabelSelector}
                    onChange={onValueChange}
                    error={error?.fields?.categories?.$internal}
                    disabled={organizationOptionsLoading || !!organizationOptionsError}
                />
                <div className={styles.formButtons}>
                    <Button
                        name={undefined}
                        onClick={onResetFilters}
                        title="Reset"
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

export default OrganizationFilter;
