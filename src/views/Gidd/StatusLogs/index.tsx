import React, { useMemo } from 'react';
import { gql, useQuery } from '@apollo/client';
import { _cs } from '@togglecorp/fujs';
import {
    Table,
    Pager,
    SortContext,
} from '@togglecorp/toggle-ui';
import {
    IoCheckmarkCircle,
    IoCloseCircle,
    IoEllipse,
} from 'react-icons/io5';

import Container from '#components/Container';
import Loading from '#components/Loading';
import TableMessage from '#components/TableMessage';
import {
    createTextColumn,
    createDateTimeColumn,
} from '#components/tableHelpers';
import {
    diff,
    formatElapsedTime,
    hasNoData,
} from '#utils/common';
import useFilterState from '#hooks/useFilterState';
import { PurgeNull } from '#types';
import {
    StatusLogsQuery,
    StatusLogsQueryVariables,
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

type StatusLogFields = NonNullable<NonNullable<StatusLogsQuery['giddLogs']>['results']>[number];
type StatusLogFilters = NonNullable<StatusLogsQueryVariables['filters']>;

const keySelector = (item: StatusLogFields) => item.id;

interface LogStatusProps {
    status: StatusLogFields['status'];
    statusDisplay: string | null | undefined;
}

function LogStatus(props: LogStatusProps) {
    const { status, statusDisplay } = props;
    let icon;
    if (status === 'SUCCESS') {
        icon = <IoCheckmarkCircle className={styles.successIcon} />;
    } else if (status === 'FAILED') {
        icon = <IoCloseCircle className={styles.failedIcon} />;
    } else {
        icon = <IoEllipse className={styles.pendingIcon} />;
    }
    return (
        <div className={styles.logStatus}>
            {icon}
            {statusDisplay}
        </div>
    );
}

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

    const statusLogVariables = useMemo(
        (): StatusLogsQueryVariables => ({
            ordering,
            page,
            pageSize,
            filters: filter,
        }),
        [ordering, page, pageSize, filter],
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

    const statusLogs = statusLogData?.giddLogs?.results;
    const totalStatusLogsCount = statusLogData?.giddLogs?.totalCount ?? 0;

    const columns = useMemo(
        () => ([
            createTextColumn<StatusLogFields, string>(
                'release',
                'Release',
                (item) => item.release?.name,
                undefined,
                'large',
            ),
            {
                ...createTextColumn<StatusLogFields, string>(
                    'status',
                    'Status',
                    (item) => item.statusDisplay,
                    undefined,
                    'small',
                ),
                cellRenderer: LogStatus,
                cellRendererParams: (_: string, item: StatusLogFields): LogStatusProps => ({
                    status: item.status,
                    statusDisplay: item.statusDisplay,
                }),
            },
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
            createDateTimeColumn<StatusLogFields, string>(
                'completed_at',
                'Completed at',
                (item) => item.completedAt,
            ),
            createTextColumn<StatusLogFields, string>(
                'duration',
                'Duration',
                (item) => (item.completedAt
                    ? formatElapsedTime(diff(item.completedAt, item.triggeredAt))
                    : undefined),
                undefined,
                'small',
            ),
        ]),
        [],
    );

    return (
        <Container
            compactContent
            className={_cs(className, styles.container)}
            contentClassName={styles.content}
            heading="Activity"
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
                    emptyMessage="No activity found"
                    emptyMessageWithFilters="No activity found with applied filters"
                    errorMessage="Could not fetch activity"
                />
            )}
        </Container>
    );
}

export default StatusLogs;
