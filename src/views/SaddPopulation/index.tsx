import React, { useMemo, useCallback, useContext, useState } from 'react';
import { _cs } from '@togglecorp/fujs';
import {
    gql,
    useMutation,
    useQuery,
} from '@apollo/client';
import {
    Modal,
    Pager,
    SortContext,
    Table,
} from '@togglecorp/toggle-ui';
import { IoCloudUploadOutline } from 'react-icons/io5';

import Container from '#components/Container';
import FileUploader from '#components/FileUploader';
import Loading from '#components/Loading';
import NotificationContext from '#components/NotificationContext';
import PageHeader from '#components/PageHeader';
import TableMessage from '#components/TableMessage';
import {
    createTextColumn,
    createNumberColumn,
    createDateTimeColumn,
} from '#components/tableHelpers';
import useFilterState from '#hooks/useFilterState';
import { hasNoData } from '#utils/common';
import {
    SaddPopulationListQuery,
    SaddPopulationListQueryVariables,
    SaddUploadPopulationMutation,
    SaddUploadPopulationMutationVariables,
} from '#generated/types';

import SaddPopulationFilter, { SaddPopulationFilterFields } from './SaddPopulationFilter';
import styles from './styles.module.css';

const SADD_POPULATION_LIST = gql`
    query SaddPopulationList(
        $ordering: String,
        $page: Int,
        $pageSize: Int,
        $filters: SaddPopulationFilterDataInputType,
    ) {
        saddPopulationList(
            filters: $filters,
            ordering: $ordering,
            page: $page,
            pageSize: $pageSize
        ) {
            page
            pageSize
            totalCount
            results {
                id
                year
                sex
                sexDisplay
                isActive
                zeroToFour
                fiveToEleven
                twelveToSeventeen
                eighteenToFiftynine
                sixtyPlus
                createdAt
                createdBy {
                    id
                    fullName
                }
                country {
                    id
                    iso3
                    idmcShortName
                }
            }
        }
    }
`;

const SADD_UPLOAD_POPULATION = gql`
    mutation SaddUploadPopulation($file: Upload!) {
        saddUploadPopulation(file: $file) {
            errors
            ok
        }
    }
`;

type SaddPopulationFields = NonNullable<NonNullable<SaddPopulationListQuery['saddPopulationList']>['results']>[number];

const MAX_UPLOAD_SIZE_IN_MB = 512;
const MAX_ERRORS_SHOWN = 100;

interface RowError {
    id: string;
    row: number | undefined;
    column: string;
    message: string;
}

function transformUploadError(
    error: { field?: string, messages?: string },
    index: number,
): RowError {
    const message = error.messages ?? 'Some error occurred!';
    const rowMatch = error.field?.match(/^row_(\d+)$/);
    const messageMatch = rowMatch && message.match(/^(\w+): (.*)$/);
    return {
        id: String(index),
        row: rowMatch ? Number(rowMatch[1]) : undefined,
        column: messageMatch ? messageMatch[1] : '-',
        message: messageMatch ? messageMatch[2] : message,
    };
}

function getTotal(item: SaddPopulationFields) {
    return item.zeroToFour
        + item.fiveToEleven
        + item.twelveToSeventeen
        + item.eighteenToFiftynine
        + item.sixtyPlus;
}

const keySelector = (item: SaddPopulationFields) => item.id;
const errorKeySelector = (item: RowError) => item.id;

const errorColumns = [
    createNumberColumn<RowError, string>('row', 'Row', (item) => item.row, undefined, 'very-small'),
    createTextColumn<RowError, string>('column', 'Column', (item) => item.column, undefined, 'small'),
    createTextColumn<RowError, string>('message', 'Error', (item) => item.message, undefined, 'large'),
];

interface SaddPopulationProps {
    className?: string;
}

function SaddPopulation(props: SaddPopulationProps) {
    const { className } = props;

    const {
        page,
        rawPage,
        setPage,

        ordering,
        sortState,

        rawFilter,
        initialFilter,
        filter,
        setFilter,

        pageSize,
        rawPageSize,
        setPageSize,
    } = useFilterState<SaddPopulationFilterFields>({
        filter: {},
        ordering: {
            name: 'year',
            direction: 'dsc',
        },
    });

    const { notify } = useContext(NotificationContext);

    const [uploadErrors, setUploadErrors] = useState<RowError[] | undefined>();

    const saddPopulationListVariables = useMemo(
        (): SaddPopulationListQueryVariables => ({
            ordering,
            page,
            pageSize,
            filters: { year: filter.year },
        }),
        [ordering, page, pageSize, filter.year],
    );

    const {
        previousData,
        data: saddPopulationListData = previousData,
        loading: saddPopulationListLoading,
        error: saddPopulationListError,
        refetch: refetchSaddPopulationList,
    } = useQuery<SaddPopulationListQuery, SaddPopulationListQueryVariables>(SADD_POPULATION_LIST, {
        variables: saddPopulationListVariables,
    });

    const totalCount = saddPopulationListData?.saddPopulationList?.totalCount ?? 0;
    const saddPopulations = saddPopulationListData?.saddPopulationList?.results;

    const [
        uploadSaddPopulation,
        { loading: uploadPending },
    ] = useMutation<SaddUploadPopulationMutation, SaddUploadPopulationMutationVariables>(
        SADD_UPLOAD_POPULATION,
        {
            onCompleted: (response) => {
                const { saddUploadPopulation: uploadResponse } = response;
                if (!uploadResponse) {
                    return;
                }
                const { errors, ok } = uploadResponse;
                if (errors && errors.length > 0) {
                    setUploadErrors(errors.map(transformUploadError));
                }
                if (ok) {
                    notify({
                        children: 'SADD population uploaded successfully!',
                        variant: 'success',
                    });
                    refetchSaddPopulationList();
                }
            },
            onError: (error) => {
                notify({
                    children: error.message,
                    variant: 'error',
                });
            },
        },
    );

    const columns = useMemo(
        () => ([
            createTextColumn<SaddPopulationFields, string>(
                'country',
                'Country',
                (item) => item.country.idmcShortName,
                { sortable: true },
                'medium',
            ),
            createTextColumn<SaddPopulationFields, string>(
                'country__iso3',
                'ISO3',
                (item) => item.country.iso3,
                { sortable: true },
                'very-small',
            ),
            createTextColumn<SaddPopulationFields, string>(
                'year',
                'Year',
                (item) => String(item.year),
                { sortable: true },
                'very-small',
            ),
            createTextColumn<SaddPopulationFields, string>(
                'sex',
                'Sex',
                (item) => item.sexDisplay,
                undefined,
                'very-small',
            ),
            createNumberColumn<SaddPopulationFields, string>(
                'zeroToFour',
                '0-4',
                (item) => item.zeroToFour,
                { sortable: true },
                'small',
            ),
            createNumberColumn<SaddPopulationFields, string>(
                'fiveToEleven',
                '5-11',
                (item) => item.fiveToEleven,
                { sortable: true },
                'small',
            ),
            createNumberColumn<SaddPopulationFields, string>(
                'twelveToSeventeen',
                '12-17',
                (item) => item.twelveToSeventeen,
                { sortable: true },
                'small',
            ),
            createNumberColumn<SaddPopulationFields, string>(
                'eighteenToFiftynine',
                '18-59',
                (item) => item.eighteenToFiftynine,
                { sortable: true },
                'small',
            ),
            createNumberColumn<SaddPopulationFields, string>(
                'sixtyPlus',
                '60+',
                (item) => item.sixtyPlus,
                { sortable: true },
                'small',
            ),
            createNumberColumn<SaddPopulationFields, string>(
                'total',
                'Total',
                getTotal,
                { sortable: true },
                'small',
            ),
            createTextColumn<SaddPopulationFields, string>(
                'status',
                'Status',
                (item) => (item.isActive ? 'Active' : 'Archived'),
                undefined,
                'very-small',
            ),
            createTextColumn<SaddPopulationFields, string>(
                'createdBy',
                'Changed By',
                (item) => item.createdBy?.fullName,
                undefined,
                'small',
            ),
            createDateTimeColumn<SaddPopulationFields, string>(
                'createdAt',
                'Changed On',
                (item) => item.createdAt,
                { sortable: true },
            ),
        ]),
        [],
    );

    const handleFileUpload = useCallback(
        (files: File[]) => {
            const [file] = files;
            if (file.size > MAX_UPLOAD_SIZE_IN_MB * 1024 * 1024) {
                notify({
                    children: `File is larger than ${MAX_UPLOAD_SIZE_IN_MB} MB and was not read.`,
                    variant: 'error',
                });
                return;
            }
            setUploadErrors(undefined);
            uploadSaddPopulation({
                variables: { file },
                context: {
                    hasUpload: true,
                },
            });
        },
        [notify, uploadSaddPopulation],
    );

    const hideUploadErrors = useCallback(() => setUploadErrors(undefined), []);

    return (
        <div className={_cs(styles.saddPopulation, className)}>
            <div className={styles.mainContent}>
                <PageHeader
                    title="SADD Population"
                    actions={(
                        <FileUploader
                            name={undefined}
                            onChange={handleFileUpload}
                            accept=".csv"
                            disabled={uploadPending}
                            variant="primary"
                            icons={<IoCloudUploadOutline />}
                        >
                            Upload WPP CSV
                        </FileUploader>
                    )}
                />
                <Container
                    compactContent
                    contentClassName={styles.content}
                    heading="SADD Population"
                    description={(
                        <SaddPopulationFilter
                            currentFilter={rawFilter}
                            initialFilter={initialFilter}
                            onFilterChange={setFilter}
                        />
                    )}
                    footerContent={(
                        <Pager
                            activePage={rawPage}
                            itemsCount={totalCount}
                            maxItemsPerPage={rawPageSize}
                            onActivePageChange={setPage}
                            onItemsPerPageChange={setPageSize}
                        />
                    )}
                >
                    {(saddPopulationListLoading || uploadPending) && <Loading absolute />}
                    <SortContext.Provider value={sortState}>
                        {totalCount > 0 && (
                            <Table
                                data={saddPopulations}
                                keySelector={keySelector}
                                columns={columns}
                                resizableColumn
                                fixedColumnWidth
                            />
                        )}
                    </SortContext.Provider>
                    {!saddPopulationListLoading && (
                        <TableMessage
                            errored={!!saddPopulationListError}
                            filtered={!hasNoData(filter)}
                            totalItems={totalCount}
                            emptyMessage="No population data found"
                            emptyMessageWithFilters="No population data found with applied filters"
                            errorMessage="Could not fetch population data"
                        />
                    )}
                </Container>
                {uploadErrors && (
                    <Modal
                        heading="Upload rejected"
                        onClose={hideUploadErrors}
                        size="large"
                    >
                        <p>
                            No rows were created or changed.
                            {uploadErrors.length > MAX_ERRORS_SHOWN && ` Showing first ${MAX_ERRORS_SHOWN} of ${uploadErrors.length} errors.`}
                        </p>
                        <Table
                            data={uploadErrors.slice(0, MAX_ERRORS_SHOWN)}
                            keySelector={errorKeySelector}
                            columns={errorColumns}
                            fixedColumnWidth
                        />
                    </Modal>
                )}
            </div>
        </div>
    );
}

export default SaddPopulation;
