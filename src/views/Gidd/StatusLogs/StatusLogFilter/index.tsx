import React, { useCallback, useEffect } from 'react';
import {
    Button,
    DateInput,
    MultiSelectInput,
} from '@togglecorp/toggle-ui';
import { _cs } from '@togglecorp/fujs';
import {
    ObjectSchema,
    useForm,
    createSubmitHandler,
} from '@togglecorp/toggle-form';
import { gql, useQuery } from '@apollo/client';

import NonFieldError from '#components/NonFieldError';
import UserMultiSelectInput from '#components/selections/UserMultiSelectInput';
import { enumKeySelector, enumLabelSelector } from '#utils/common';
import { PartialForm, PurgeNull } from '#types';
import {
    StatusLogsQueryVariables,
    StatusLogFilterOptionsQuery,
} from '#generated/types';

import styles from './styles.module.css';

const STATUS_LOG_FILTER_OPTIONS = gql`
    query StatusLogFilterOptions {
        logStatus: __type(name: "GiddStatusLogTypeEnum") {
            enumValues {
                name
                description
            }
        }
        giddReleases(ordering: "-created_at", pageSize: 100) {
            results {
                id
                name
                version
            }
        }
    }
`;

type ReleaseOption = NonNullable<NonNullable<StatusLogFilterOptionsQuery['giddReleases']>['results']>[number];
const releaseKeySelector = (item: ReleaseOption) => item.id;
const releaseLabelSelector = (item: ReleaseOption) => `${item.name} (${item.version})`;

type StatusLogFilterFields = NonNullable<StatusLogsQueryVariables['filters']>;
type FormType = PurgeNull<PartialForm<StatusLogFilterFields>>;

type FormSchema = ObjectSchema<FormType>
type FormSchemaFields = ReturnType<FormSchema['fields']>;

// NOTE: the server filters triggered at by a single day, not a range
const schema: FormSchema = {
    fields: (): FormSchemaFields => ({
        releases: [],
        status: [],
        triggeredBy: [],
        triggeredAt: [],
    }),
};

interface StatusLogFilterProps {
    className?: string;
    currentFilter: PartialForm<FormType>;
    initialFilter: PartialForm<FormType>;
    onFilterChange: (value: PartialForm<FormType>) => void;
}

function StatusLogFilter(props: StatusLogFilterProps) {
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
    } = useQuery<StatusLogFilterOptionsQuery>(STATUS_LOG_FILTER_OPTIONS);

    // NOTE: Set the form value when initialFilter and currentFilter is changed on parent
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
    const optionsDisabled = optionsLoading || !!optionsError;

    return (
        <form
            className={_cs(className, styles.queryForm)}
            onSubmit={createSubmitHandler(validate, onErrorSet, handleSubmit)}
        >
            <NonFieldError>
                {error?.$internal}
            </NonFieldError>
            <div className={styles.contentContainer}>
                <MultiSelectInput
                    className={styles.input}
                    options={optionsData?.giddReleases?.results}
                    label="Release"
                    placeholder="All releases"
                    name="releases"
                    value={value.releases}
                    onChange={onValueChange}
                    keySelector={releaseKeySelector}
                    labelSelector={releaseLabelSelector}
                    error={error?.fields?.releases?.$internal}
                    disabled={optionsDisabled}
                />
                <MultiSelectInput
                    className={styles.input}
                    options={optionsData?.logStatus?.enumValues}
                    label="Status"
                    placeholder="All"
                    name="status"
                    value={value.status}
                    onChange={onValueChange}
                    keySelector={enumKeySelector}
                    labelSelector={enumLabelSelector}
                    error={error?.fields?.status?.$internal}
                    disabled={optionsDisabled}
                />
                <UserMultiSelectInput
                    className={styles.input}
                    label="Triggered by"
                    placeholder="Anyone"
                    name="triggeredBy"
                    value={value.triggeredBy}
                    onChange={onValueChange}
                    error={error?.fields?.triggeredBy?.$internal}
                />
                <DateInput
                    className={styles.input}
                    label="Triggered at"
                    name="triggeredAt"
                    value={value.triggeredAt}
                    onChange={onValueChange}
                    error={error?.fields?.triggeredAt}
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

export default StatusLogFilter;
