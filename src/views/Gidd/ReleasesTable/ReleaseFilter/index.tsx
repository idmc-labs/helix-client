import React, { useCallback, useEffect } from 'react';
import {
    TextInput,
    Button,
    DateInput,
    MultiSelectInput,
} from '@togglecorp/toggle-ui';
import { gql, useQuery } from '@apollo/client';
import { _cs } from '@togglecorp/fujs';
import {
    ObjectSchema,
    useForm,
    createSubmitHandler,
} from '@togglecorp/toggle-form';
import { IoSearchOutline } from 'react-icons/io5';

import NonFieldError from '#components/NonFieldError';
import UserMultiSelectInput from '#components/selections/UserMultiSelectInput';
import { enumKeySelector, enumLabelSelector } from '#utils/common';
import { PartialForm, PurgeNull } from '#types';
import {
    GiddReleaseListQueryVariables,
    GiddReleaseFilterOptionsQuery,
} from '#generated/types';

import styles from './styles.module.css';

type ReleaseFilterFields = NonNullable<GiddReleaseListQueryVariables['filters']>;
type FormType = PurgeNull<PartialForm<ReleaseFilterFields>>;

type FormSchema = ObjectSchema<FormType>
type FormSchemaFields = ReturnType<FormSchema['fields']>;

const RELEASE_FILTER_OPTIONS = gql`
    query GiddReleaseFilterOptions {
        releaseStatus: __type(name: "GiddReleaseStatusEnum") {
            enumValues {
                name
                description
            }
        }
    }
`;

const schema: FormSchema = {
    fields: (): FormSchemaFields => ({
        search: [],
        status: [],
        releaseDate: [],
        createdBy: [],
    }),
};

interface ReleaseFilterProps {
    className?: string;
    currentFilter: PartialForm<FormType>;
    initialFilter: PartialForm<FormType>;
    onFilterChange: (value: PartialForm<FormType>) => void;
}

function ReleaseFilter(props: ReleaseFilterProps) {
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

    const {
        data: optionsData,
        loading: optionsLoading,
        error: optionsError,
    } = useQuery<GiddReleaseFilterOptionsQuery>(RELEASE_FILTER_OPTIONS);

    useEffect(
        () => {
            if (initialFilter === currentFilter) {
                onValueSet(initialFilter);
            }
        },
        [currentFilter, initialFilter, onValueSet],
    );

    const handleReset = useCallback(
        () => {
            onValueSet(initialFilter);
            onFilterChange(initialFilter);
        },
        [onValueSet, onFilterChange, initialFilter],
    );

    const handleSubmit = useCallback(
        (finalValues: FormType) => {
            onValueSet(finalValues);
            onFilterChange(finalValues);
        },
        [onValueSet, onFilterChange],
    );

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
                    label="Name or version"
                    placeholder="Search"
                    name="search"
                    value={value.search}
                    onChange={onValueChange}
                    error={error?.fields?.search}
                />
                <MultiSelectInput
                    className={styles.input}
                    options={optionsData?.releaseStatus?.enumValues}
                    label="Status"
                    name="status"
                    value={value.status}
                    onChange={onValueChange}
                    keySelector={enumKeySelector}
                    labelSelector={enumLabelSelector}
                    error={error?.fields?.status?.$internal}
                    disabled={optionsLoading || !!optionsError}
                />
                <DateInput
                    className={styles.input}
                    label="Release date"
                    name="releaseDate"
                    value={value.releaseDate}
                    onChange={onValueChange}
                    error={error?.fields?.releaseDate}
                />
                <UserMultiSelectInput
                    className={styles.input}
                    label="Created by"
                    name="createdBy"
                    value={value.createdBy}
                    permissions={['manage_release_gidd']}
                    onChange={onValueChange}
                    error={error?.fields?.createdBy?.$internal}
                />
                <div className={styles.formButtons}>
                    <Button
                        name={undefined}
                        onClick={handleReset}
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

export default ReleaseFilter;
