import React, { useMemo } from 'react';
import { gql, useQuery } from '@apollo/client';
import { _cs } from '@togglecorp/fujs';
import {
    Table,
    Pager,
    SortContext,
} from '@togglecorp/toggle-ui';

import Container from '#components/Container';
import Loading from '#components/Loading';
import TableMessage from '#components/TableMessage';
import { formatDate, formatDateTimeLong } from '#components/DateTime';
import {
    createTextColumn,
    createDateTimeColumn,
} from '#components/tableHelpers';
import {
    diff,
    expandObject,
    formatElapsedTime,
    hasNoData,
} from '#utils/common';
import useFilterState from '#hooks/useFilterState';
import { PurgeNull } from '#types';
import {
    StatusLogsQuery,
    StatusLogsQueryVariables,
    FailedStatusLogsCountQuery,
    FailedStatusLogsCountQueryVariables,
} from '#generated/types';

import StatusLogFilter from './StatusLogFilter';
import styles from './styles.module.css';

// NOTE: exporting so that publishing can refetch the logs
export const STATUS_LOGS = gql`
    query StatusLogs(
        $ordering: String,
        $page: Int,
        $pageSize: Int,
        $filters: GiddStatusLogFilterDataInputType,
    ) {
        giddLogs(
            pageSize: $pageSize,
            page: $page,
            ordering: $ordering,
            filters: $filters,
        ) {
            totalCount
            results {
                id
                completedAt
                status
                statusDisplay
                triggeredAt
                triggeredBy {
                    id
                    fullName
                }
                release {
                    id
                    name
                    version
                }
            }
        }
    }
`;

const FAILED_STATUS_LOGS_COUNT = gql`
    query FailedStatusLogsCount($filters: GiddStatusLogFilterDataInputType) {
        giddLogs(filters: $filters, pageSize: 1) {
            totalCount
        }
    }
`;

type StatusLogFields = NonNullable<NonNullable<StatusLogsQuery['giddLogs']>['results']>[number];
type StatusLogFilters = NonNullable<StatusLogsQueryVariables['filters']>;

const keySelector = (item: StatusLogFields) => item.id;

interface StatusLogsProps {
    className?: string;
}

function StatusLogs(props: StatusLogsProps) {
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

        rawPageSize,
        pageSize,
        setPageSize,
    } = useFilterState<PurgeNull<StatusLogFilters>>({
        filter: {},
        ordering: {
            name: 'triggered_at',
            direction: 'dsc',
        },
    });

    const filters = useMemo(
        () => expandObject<StatusLogFilters>(filter, {}),
        [filter],
    );

    const statusLogVariables = useMemo(
        (): StatusLogsQueryVariables => ({
            ordering,
            page,
            pageSize,
            filters,
        }),
        [ordering, page, pageSize, filters],
    );

    const {
        previousData,
        data: statusLogData = previousData,
        loading: statusLogDataLoading,
        error: statusLogDataError,
    } = useQuery<StatusLogsQuery, StatusLogsQueryVariables>(
        STATUS_LOGS,
        { variables: statusLogVariables },
    );

    // NOTE: the failed count follows the applied filters
    const { data: failedData } = useQuery<
        FailedStatusLogsCountQuery,
        FailedStatusLogsCountQueryVariables
    >(FAILED_STATUS_LOGS_COUNT, {
        variables: {
            filters: { ...filters, status: ['FAILED'] },
        },
    });

    const statusLogs = statusLogData?.giddLogs?.results;
    const totalStatusLogsCount = statusLogData?.giddLogs?.totalCount ?? 0;
    // NOTE: no failed runs are listed when the status filter leaves them out
    const failedCount = !filters.status?.length || filters.status.includes('FAILED')
        ? failedData?.giddLogs?.totalCount ?? 0
        : 0;
    // NOTE: the first log on page 1 is the latest only when sorted newest first
    const latestRun = page === 1 && ordering === '-triggered_at'
        ? statusLogs?.[0]
        : undefined;

    const columns = useMemo(
        () => ([
            createTextColumn<StatusLogFields, string>(
                'release',
                'Release',
                (item) => item.release?.name,
                undefined,
                'large',
            ),
            createTextColumn<StatusLogFields, string>(
                'status',
                'Status',
                (item) => item.statusDisplay,
                undefined,
                'small',
            ),
            createTextColumn<StatusLogFields, string>(
                'triggered_by',
                'Triggered by',
                (item) => item.triggeredBy?.fullName,
            ),
            createDateTimeColumn<StatusLogFields, string>(
                'triggered_at',
                'Triggered at',
                (item) => item.triggeredAt,
                { sortable: true },
            ),
            createTextColumn<StatusLogFields, string>(
                'completed_at',
                'Completed at',
                (item) => {
                    if (!item.completedAt) {
                        return undefined;
                    }
                    const took = formatElapsedTime(diff(item.completedAt, item.triggeredAt));
                    return `${formatDateTimeLong(item.completedAt)} · took ${took}`;
                },
                undefined,
                'large',
            ),
        ]),
        [],
    );

    return (
        <Container
            compactContent
            className={_cs(className, styles.container)}
            contentClassName={styles.content}
            heading="Status Logs"
            headerActions={totalStatusLogsCount > 0 && (
                <span>
                    {`${totalStatusLogsCount} runs · ${failedCount} failed`}
                    {latestRun && ` · latest ${formatDate(latestRun.triggeredAt)}`}
                </span>
            )}
            description={(
                <StatusLogFilter
                    currentFilter={rawFilter}
                    initialFilter={initialFilter}
                    onFilterChange={setFilter}
                />
            )}
            footerContent={(
                <Pager
                    activePage={rawPage}
                    itemsCount={totalStatusLogsCount}
                    maxItemsPerPage={rawPageSize}
                    onActivePageChange={setPage}
                    onItemsPerPageChange={setPageSize}
                />
            )}
        >
            {statusLogDataLoading && <Loading absolute />}
            {totalStatusLogsCount > 0 && (
                <SortContext.Provider value={sortState}>
                    <Table
                        className={styles.table}
                        data={statusLogs}
                        keySelector={keySelector}
                        columns={columns}
                        resizableColumn
                        fixedColumnWidth
                    />
                </SortContext.Provider>
            )}
            {!statusLogDataLoading && (
                <TableMessage
                    errored={!!statusLogDataError}
                    filtered={!hasNoData(filter)}
                    totalItems={totalStatusLogsCount}
                    emptyMessage="No status logs found"
                    emptyMessageWithFilters="No status logs found with applied filters"
                    errorMessage="Could not fetch status logs"
                />
            )}
        </Container>
    );
}

export default StatusLogs;
