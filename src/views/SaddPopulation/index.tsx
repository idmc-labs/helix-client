import React, { useMemo, useCallback, useContext } from 'react';
import { getOperationName } from 'apollo-link';
import { _cs } from '@togglecorp/fujs';
import {
    gql,
    useMutation,
    useQuery,
} from '@apollo/client';
import {
    Button,
    ConfirmButton,
    Pager,
    SortContext,
    Table,
} from '@togglecorp/toggle-ui';

import Container from '#components/Container';
import DomainContext from '#components/DomainContext';
import Loading from '#components/Loading';
import { DOWNLOADS_COUNT } from '#components/Navbar/Downloads';
import NotificationContext from '#components/NotificationContext';
import PageHeader from '#components/PageHeader';
import TableMessage from '#components/TableMessage';
import {
    createTextColumn,
    createNumberColumn,
    createDateTimeColumn,
} from '#components/tableHelpers';
import useFilterState from '#hooks/useFilterState';
import useModalState from '#hooks/useModalState';
import {
    ExportSaddPopulationMutation,
    ExportSaddPopulationMutationVariables,
    SaddPopulationListQuery,
    SaddPopulationListQueryVariables,
} from '#generated/types';

import SaddPopulationFilter, { SaddPopulationFilterFields } from './SaddPopulationFilter';
import UploadWppModal from './UploadWppModal';
import styles from './styles.module.css';

const downloadsCountQueryName = getOperationName(DOWNLOADS_COUNT);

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
                sexDisplay
                isActive
                zeroToFour
                fiveToEleven
                twelveToSeventeen
                eighteenToFiftynine
                sixtyPlus
                total
                modifiedAt
                lastModifiedBy {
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

const EXPORT_SADD_POPULATION = gql`
    mutation ExportSaddPopulation(
        $filters: SaddPopulationFilterDataInputType!,
    ) {
        exportSaddPopulation(filters: $filters) {
            errors
            ok
        }
    }
`;

type SaddPopulationFields = NonNullable<NonNullable<SaddPopulationListQuery['saddPopulationList']>['results']>[number];

const keySelector = (item: SaddPopulationFields) => item.id;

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
        filter: { status: 'ACTIVE' },
        ordering: {
            name: 'year',
            direction: 'dsc',
        },
    });

    const {
        notify,
        notifyGQLError,
    } = useContext(NotificationContext);
    const { user } = useContext(DomainContext);
    const canUpload = !!user?.permissions?.sadd_population?.upload;

    const saddPopulationListVariables = useMemo(
        (): SaddPopulationListQueryVariables => ({
            ordering,
            page,
            pageSize,
            filters: filter,
        }),
        [ordering, page, pageSize, filter],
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
        shouldShowUploadModal, ,
        showUploadModal,
        hideUploadModal,
    ] = useModalState();

    const handleUpload = useCallback(
        () => {
            refetchSaddPopulationList();
            hideUploadModal();
        },
        [refetchSaddPopulationList, hideUploadModal],
    );

    const [
        exportSaddPopulation,
        { loading: exportPending },
    ] = useMutation<ExportSaddPopulationMutation, ExportSaddPopulationMutationVariables>(
        EXPORT_SADD_POPULATION,
        {
            refetchQueries: downloadsCountQueryName ? [downloadsCountQueryName] : undefined,
            onCompleted: (response) => {
                const { exportSaddPopulation: exportResponse } = response;
                if (!exportResponse) {
                    return;
                }
                const { errors, ok } = exportResponse;
                if (errors) {
                    notifyGQLError(errors);
                }
                if (ok) {
                    notify({
                        children: 'Export started successfully!',
                    });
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

    const handleExportTableData = useCallback(
        () => {
            exportSaddPopulation({
                variables: { filters: filter },
            });
        },
        [exportSaddPopulation, filter],
    );

    const columns = useMemo(
        () => ([
            createTextColumn<SaddPopulationFields, string>(
                'country__idmc_short_name',
                'Country',
                (item) => item.country.idmcShortName,
                { sortable: true },
                'medium',
            ),
            createTextColumn<SaddPopulationFields, string>(
                'iso3',
                'ISO3',
                (item) => item.country.iso3,
                undefined,
                'very-small',
            ),
            createTextColumn<SaddPopulationFields, string>(
                'year',
                'Year',
                (item) => String(item.year),
                { sortable: true },
                'small',
            ),
            createTextColumn<SaddPopulationFields, string>(
                'sex',
                'Sex',
                (item) => item.sexDisplay,
                { sortable: true },
                'small',
            ),
            createNumberColumn<SaddPopulationFields, string>(
                'zeroToFour',
                '0-4',
                (item) => item.zeroToFour,
                { sortable: true },
                'medium',
            ),
            createNumberColumn<SaddPopulationFields, string>(
                'fiveToEleven',
                '5-11',
                (item) => item.fiveToEleven,
                { sortable: true },
                'medium',
            ),
            createNumberColumn<SaddPopulationFields, string>(
                'twelveToSeventeen',
                '12-17',
                (item) => item.twelveToSeventeen,
                { sortable: true },
                'medium',
            ),
            createNumberColumn<SaddPopulationFields, string>(
                'eighteenToFiftynine',
                '18-59',
                (item) => item.eighteenToFiftynine,
                { sortable: true },
                'medium',
            ),
            createNumberColumn<SaddPopulationFields, string>(
                'sixtyPlus',
                '60+',
                (item) => item.sixtyPlus,
                { sortable: true },
                'medium',
            ),
            createNumberColumn<SaddPopulationFields, string>(
                'total',
                'Total',
                (item) => item.total,
                undefined,
                'medium',
            ),
            createTextColumn<SaddPopulationFields, string>(
                'status',
                'Status',
                (item) => (item.isActive ? 'Active' : 'Archived'),
                undefined,
                'small',
            ),
            createTextColumn<SaddPopulationFields, string>(
                'lastModifiedBy',
                'Modified By',
                (item) => item.lastModifiedBy?.fullName,
                undefined,
                'small',
            ),
            createDateTimeColumn<SaddPopulationFields, string>(
                'modifiedAt',
                'Modified At',
                (item) => item.modifiedAt,
            ),
        ]),
        [],
    );

    return (
        <div className={_cs(styles.saddPopulation, className)}>
            <div className={styles.mainContent}>
                <PageHeader
                    title="SADD Population"
                />
                <Container
                    compactContent
                    contentClassName={styles.content}
                    heading="SADD Population"
                    headerActions={(
                        <>
                            {canUpload && (
                                <Button
                                    name={undefined}
                                    onClick={showUploadModal}
                                >
                                    Import
                                </Button>
                            )}
                            <ConfirmButton
                                confirmationHeader="Confirm Export"
                                confirmationMessage="Are you sure you want to export this table data?"
                                name={undefined}
                                onConfirm={handleExportTableData}
                                disabled={exportPending}
                            >
                                Export
                            </ConfirmButton>
                        </>
                    )}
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
                    {saddPopulationListLoading && <Loading absolute />}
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
                            filtered={filter !== initialFilter}
                            totalItems={totalCount}
                            emptyMessage="No population data found"
                            emptyMessageWithFilters="No population data found with applied filters"
                            errorMessage="Could not fetch population data"
                        />
                    )}
                </Container>
            </div>
            {shouldShowUploadModal && (
                <UploadWppModal
                    onClose={hideUploadModal}
                    onUpload={handleUpload}
                />
            )}
        </div>
    );
}

export default SaddPopulation;
