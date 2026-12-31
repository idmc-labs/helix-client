import React, { useContext, useMemo, useCallback } from 'react';
import {
    TextInput,
    SelectInput,
    Button,
    Chip,
} from '@togglecorp/toggle-ui';
import {
    PartialForm,
    PurgeNull,
    useForm,
    ObjectSchema,
    createSubmitHandler,
    removeNull,
    idCondition,
    requiredStringCondition,
    arrayCondition,
    requiredCondition,
} from '@togglecorp/toggle-form';
import {
    gql,
    useMutation,
    useQuery,
    MutationUpdaterFn,
} from '@apollo/client';

import useOptions from '#hooks/useOptions';
import MarkdownEditor from '#components/MarkdownEditor';
import CountryMultiSelectInput from '#components/selections/CountryMultiSelectInput';
import Row from '#components/Row';
import NonFieldError from '#components/NonFieldError';
import NotificationContext from '#components/NotificationContext';
import Loading from '#components/Loading';
import useDebouncedValue from '#hooks/useDebouncedValue';

import { transformToFormError } from '#utils/errorTransform';

import {
    basicEntityKeySelector,
    basicEntityLabelSelector,
    enumKeySelector,
    enumLabelSelector,
    GetEnumOptions,
    WithId,
} from '#utils/common';

import {
    SourceSubTypeListQuery,
    OrganizationsNamesQuery,
    OrganizationsNamesQueryVariables,
    OrganizationQuery,
    OrganizationQueryVariables,
    CreateOrganizationMutation,
    CreateOrganizationMutationVariables,
    UpdateOrganizationMutation,
    UpdateOrganizationMutationVariables,
} from '#generated/types';

import {
    sourceSubTypeGroupKeySelector,
    sourceSubTypeGroupLabelSelector,
} from '#utils/organization';
import styles from './styles.module.css';

const GET_SOURCE_SUB_TYPE_LIST = gql`
    query SourceSubTypeList {
        sourceSubTypeList(pageSize: 100) {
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
    }
`;

const GET_ORGANIZATIONS_LIST = gql`
    query OrganizationsNames(
        $name: String,
        $pageSize: Int,
    ) {
        organizationList(
            pageSize: $pageSize,
            filters: { search: $name },
        ) {
            results {
                id
                name
            }
            totalCount
        }
    }
`;

const CREATE_ORGANIZATION = gql`
    mutation CreateOrganization($organization: OrganizationCreateInputType!) {
        createOrganization(data: $organization) {
            result {
                id
                name
                shortName
                sourceSubType {
                    id
                    name
                  createdAt
                }
                methodology
                category
                countries {
                    id
                    idmcShortName
                    boundingBox
                    geojsonUrl
                    iso2
                }
            }
            errors
        }
    }
`;

const UPDATE_ORGANIZATION = gql`
    mutation UpdateOrganization($organization: OrganizationUpdateInputType!) {
        updateOrganization(data: $organization) {
            result {
                id
                name
                shortName
                sourceSubType {
                    id
                    name
                    sourceType {
                        id
                        level
                        levelDisplay
                    }
                }
                methodology
                category
                countries {
                    id
                    idmcShortName
                    boundingBox
                    geojsonUrl
                    iso2
                }
            }
            errors
        }
    }
`;

const ORGANIZATION = gql`
    query Organization($id: ID!) {
        organization(id: $id) {
            id
            name
            shortName
            sourceSubType {
                id
                name
            }
            methodology
            category
            countries {
                id
                idmcShortName
                boundingBox
                geojsonUrl
                iso2
            }
        }
    }
`;

type OrganizationFormFields = CreateOrganizationMutationVariables['organization'];
type FormType = PurgeNull<PartialForm<WithId<OrganizationFormFields>>>;
type FormSchema = ObjectSchema<FormType>
type FormSchemaFields = ReturnType<FormSchema['fields']>;

const schema: FormSchema = {
    fields: (): FormSchemaFields => ({
        id: [idCondition],
        sourceSubType: [],
        shortName: [],
        name: [requiredStringCondition],
        methodology: [requiredStringCondition],
        category: [requiredCondition],
        countries: [arrayCondition],
    }),
};

const defaultFormValues: PartialForm<FormType> = {};

interface OrganizationFormProps {
    id?: string | undefined;
    onHideAddOrganizationModal: () => void;
    onAddOrganizationCache?: MutationUpdaterFn<CreateOrganizationMutation>;
}

function OrganizationForm(props: OrganizationFormProps) {
    const {
        id,
        onAddOrganizationCache,
        onHideAddOrganizationModal,
    } = props;

    const {
        pristine,
        value,
        error,
        onValueChange,
        validate,
        onErrorSet,
        onValueSet,
        onPristineSet,
    } = useForm(defaultFormValues, schema);

    const {
        notify,
        notifyGQLError,
    } = useContext(NotificationContext);

    const [, setCountries] = useOptions('country');
    const [, setOrganizations] = useOptions('organization');

    // NOTE: no need to query if on edit mode
    const debouncedSearchText = useDebouncedValue(id ? undefined : value?.name);

    const orgNamesVariable = useMemo(
        (): OrganizationsNamesQueryVariables | undefined => {
            if (!debouncedSearchText || debouncedSearchText.length < 3) {
                return undefined;
            }
            return {
                name: debouncedSearchText,
                pageSize: 5,
            };
        },
        [debouncedSearchText],
    );

    const {
        previousData,
        data = previousData,
    } = useQuery<OrganizationsNamesQuery>(GET_ORGANIZATIONS_LIST, {
        variables: orgNamesVariable,
        skip: !orgNamesVariable,
    });

    const organizationVariables = useMemo(
        (): OrganizationQueryVariables | undefined => (
            id ? { id } : undefined
        ),
        [id],
    );

    const {
        loading: organizationDataLoading,
        error: organizationDataError,
    } = useQuery<OrganizationQuery>(
        ORGANIZATION,
        {
            skip: !organizationVariables,
            variables: organizationVariables,
            onCompleted: (response) => {
                const { organization } = response;

                if (!organization) {
                    return;
                }

                if (organization.countries) {
                    setCountries(organization.countries);
                }

                onValueSet(removeNull({
                    ...organization,
                    sourceSubType: organization.sourceSubType?.id,
                    countries: organization.countries?.map((item) => item.id),
                }));
            },
        },
    );

    const {
        data: sourceSubTypes,
        loading: sourceSubTypesLoading,
        error: sourceSubTypesError,
    } = useQuery<SourceSubTypeListQuery>(GET_SOURCE_SUB_TYPE_LIST);

    const [
        createOrganization,
        { loading: createLoading },
    ] = useMutation<CreateOrganizationMutation, CreateOrganizationMutationVariables>(
        CREATE_ORGANIZATION,
        {
            update: onAddOrganizationCache,
            onCompleted: (response) => {
                const { createOrganization: createOrganizationRes } = response;
                if (!createOrganizationRes) {
                    return;
                }
                const { errors, result } = createOrganizationRes;
                if (errors) {
                    const formError = transformToFormError(removeNull(errors));
                    notifyGQLError(errors);
                    onErrorSet(formError);
                }
                if (result) {
                    notify({
                        children: 'Organization created successfully!',
                        variant: 'success',
                    });
                    onPristineSet(true);
                    onHideAddOrganizationModal();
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

    const [
        updateOrganization,
        { loading: updateLoading },
    ] = useMutation<UpdateOrganizationMutation, UpdateOrganizationMutationVariables>(
        UPDATE_ORGANIZATION,
        {
            onCompleted: (response) => {
                const { updateOrganization: updateOrganizationRes } = response;
                if (!updateOrganizationRes) {
                    return;
                }
                const { errors, result } = updateOrganizationRes;
                if (errors) {
                    const formError = transformToFormError(removeNull(errors));
                    notifyGQLError(errors);
                    onErrorSet(formError);
                }
                if (result) {
                    notify({
                        children: 'Organization updated successfully!',
                        variant: 'success',
                    });
                    // NOTE: Refresh the organization where it is already used as an option.
                    // Only organizations need this: they are edited from inside an entry, and a
                    // figure's classification is calculated from the saved options.
                    setOrganizations((oldOrganizations) => (
                        oldOrganizations?.some((item) => item.id === result.id) ? [result] : []
                    ));
                    onPristineSet(true);
                    onHideAddOrganizationModal();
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

    const sourceSubTypeList = sourceSubTypes?.sourceSubTypeList?.results;
    const organizationNameOptions = data?.organizationList?.results;

    const organizationCategoryList = sourceSubTypes?.organizationCategoryList?.enumValues;
    type OrganizationCategoryOptions = GetEnumOptions<
        typeof organizationCategoryList,
        NonNullable<typeof value.category>
    >;

    const loading = createLoading || organizationDataLoading || updateLoading;
    const errored = !!organizationDataError;
    const disabled = loading || errored;

    const handleSubmit = useCallback(
        (finalValues: PartialForm<FormType>) => {
            if (finalValues.id) {
                updateOrganization({
                    variables: {
                        organization: finalValues as WithId<OrganizationFormFields>,
                    },
                });
            } else {
                createOrganization({
                    variables: {
                        organization: finalValues as OrganizationFormFields,
                    },
                });
            }
        }, [createOrganization, updateOrganization],
    );

    return (
        <form
            className={styles.form}
            onSubmit={createSubmitHandler(validate, onErrorSet, handleSubmit)}
        >
            {loading && <Loading absolute />}
            <NonFieldError>
                {error?.$internal}
            </NonFieldError>
            <Row>
                <TextInput
                    label="Name *"
                    value={value.name}
                    onChange={onValueChange}
                    name="name"
                    error={error?.fields?.name}
                    disabled={disabled}
                    autoFocus
                />
                <TextInput
                    label="Short Name"
                    value={value.shortName}
                    onChange={onValueChange}
                    name="shortName"
                    error={error?.fields?.shortName}
                    disabled={disabled}
                />
            </Row>
            {value?.name && organizationNameOptions && organizationNameOptions.length > 0 && (
                <div className={styles.similarOrganizations}>
                    <div className={styles.label}>
                        Similar organizations
                    </div>
                    <div className={styles.chipCollection}>
                        {organizationNameOptions.map((item) => (
                            <Chip
                                disabled={disabled}
                                key={item.id}
                                label={item.name}
                            />
                        ))}
                    </div>
                </div>
            )}
            <Row>
                <SelectInput
                    label="Organization Type"
                    name="sourceSubType"
                    options={sourceSubTypeList}
                    value={value.sourceSubType}
                    keySelector={basicEntityKeySelector}
                    labelSelector={basicEntityLabelSelector}
                    onChange={onValueChange}
                    error={error?.fields?.sourceSubType}
                    disabled={disabled || sourceSubTypesLoading || !!sourceSubTypesError}
                    groupKeySelector={sourceSubTypeGroupKeySelector}
                    groupLabelSelector={sourceSubTypeGroupLabelSelector}
                    grouped
                />
                <SelectInput
                    label="Geographical Coverage *"
                    name="category"
                    options={organizationCategoryList as OrganizationCategoryOptions}
                    value={value.category}
                    keySelector={enumKeySelector}
                    labelSelector={enumLabelSelector}
                    onChange={onValueChange}
                    error={error?.fields?.category}
                    disabled={disabled || sourceSubTypesLoading || !!sourceSubTypesError}
                />
            </Row>
            <CountryMultiSelectInput
                label="Countries"
                name="countries"
                value={value.countries}
                onChange={onValueChange}
                error={error?.fields?.countries?.$internal}
                disabled={disabled}
            />
            <MarkdownEditor
                label="Methodology *"
                onChange={onValueChange}
                value={value.methodology}
                name="methodology"
                error={error?.fields?.methodology}
                disabled={disabled}
            />
            <div className={styles.formButtons}>
                <Button
                    name={undefined}
                    onClick={onHideAddOrganizationModal}
                    disabled={disabled}
                >
                    Cancel
                </Button>
                <Button
                    type="submit"
                    name={undefined}
                    disabled={disabled || pristine}
                    variant="primary"
                >
                    Submit
                </Button>
            </div>
        </form>
    );
}

export default OrganizationForm;
