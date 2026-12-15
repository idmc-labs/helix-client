import React, {
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import { gql, useQuery } from '@apollo/client';
import { _cs, isDefined, listToGroupList } from '@togglecorp/fujs';
import {
    Table,
    Pager,
    Button,
    SortContext,
    createExpandColumn,
    useTableRowExpansion,
} from '@togglecorp/toggle-ui';
import { IoShareOutline, IoAdd, IoInformationCircleOutline } from 'react-icons/io5';

import TableMessage from '#components/TableMessage';
import Container from '#components/Container';
import Loading from '#components/Loading';
import Message from '#components/Message';
import Row from '#components/Row';
import TextBlock from '#components/TextBlock';
import { formatDate, formatDateTimeLong } from '#components/DateTime';
import DomainContext from '#components/DomainContext';
import ActionCell, { ActionProps } from '#components/tableHelpers/Action';
import QuickActionConfirmButton from '#components/QuickActionConfirmButton';
import {
    createTextColumn,
    createDateColumn,
    createDateTimeColumn,
    createCustomActionColumn,
    EXPAND_COLUMN_WIDTH,
} from '#components/tableHelpers';
import { expandObject, hasNoData, formatElapsedTime } from '#utils/common';
import useFilterState from '#hooks/useFilterState';
import useModalState from '#hooks/useModalState';
import { PurgeNull } from '#types';
import {
    GiddReleaseListQuery,
    GiddReleaseListQueryVariables,
    GiddReleaseRunsQuery,
    GiddReleaseRunsQueryVariables,
    GiddLiveReleaseQuery,
} from '#generated/types';

import ReleaseFormModal from '../ReleaseFormModal';
import ReleaseFilter from './ReleaseFilter';
import styles from './styles.module.css';

const GIDD_RELEASE_LIST = gql`
    query GiddReleaseList(
        $ordering: String,
        $page: Int,
        $pageSize: Int,
        $filters: GiddReleaseFilterDataInputType,
    ) {
        giddReleases(
            ordering: $ordering,
            page: $page,
            pageSize: $pageSize,
            filters: $filters,
        ) {
            totalCount
            results {
                id
                name
                version
                releaseDate
                isLive
                createdBy {
                    id
                    fullName
                }
            }
        }
    }
`;

const GIDD_LIVE_RELEASE = gql`
    query GiddLiveRelease {
        giddLiveRelease {
            id
            name
            version
        }
    }
`;

// NOTE: exporting so that publishing can refetch the runs
export const GIDD_RELEASE_RUNS = gql`
    query GiddReleaseRuns($releases: [ID!], $pageSize: Int) {
        giddLogs(
            filters: { releases: $releases },
            ordering: "-triggered_at",
            pageSize: $pageSize,
        ) {
            results {
                id
                status
                triggeredAt
                completedAt
                triggeredBy {
                    id
                    fullName
                }
                release {
                    id
                }
            }
        }
    }
`;

// ponytail: status, last run, first published and the one-week window are
// derived from the runs of the visible releases, capped at the server's max
// page size (100). Move these to fields on GiddReleaseType when the server
// exposes them, so the rules live in one place.
const MAX_RUNS = 100;
const REPUBLISH_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

type ReleaseFields = NonNullable<NonNullable<GiddReleaseListQuery['giddReleases']>['results']>[number];
type RunFields = NonNullable<NonNullable<GiddReleaseRunsQuery['giddLogs']>['results']>[number];

const releaseKeySelector = (item: ReleaseFields) => item.id;
const runKeySelector = (item: RunFields) => item.id;

const runStatusLabel: Record<string, string> = {
    SUCCESS: 'Succeeded',
    FAILED: 'Failed',
    PENDING: 'Running',
};

function getDurationInSeconds(run: RunFields) {
    if (!run.completedAt) {
        return undefined;
    }
    return Math.round(
        (new Date(run.completedAt).getTime() - new Date(run.triggeredAt).getTime()) / 1000,
    );
}

interface ReleaseSummary {
    runs: RunFields[];
    lastRun: RunFields | undefined;
    firstSuccess: RunFields | undefined;
    windowOpen: boolean;
}

interface ReleasesTableProps {
    className?: string;
    onPublish: (releaseId: string) => void;
    // NOTE: a publish run is in progress or being started
    publishDisabled: boolean;
}

function ReleasesTable(props: ReleasesTableProps) {
    const {
        className,
        onPublish,
        publishDisabled,
    } = props;

    const { user } = useContext(DomainContext);
    const giddPermission = user?.permissions?.gidd;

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
    } = useFilterState<PurgeNull<NonNullable<GiddReleaseListQueryVariables['filters']>>>({
        filter: {},
        ordering: {
            name: 'release_date',
            direction: 'dsc',
        },
    });

    const [
        releaseFormShown,
        editableReleaseId,
        showReleaseForm,
        hideReleaseForm,
    ] = useModalState();

    const [expandedRow, setExpandedRow] = useState<string | undefined>();

    const handleRowExpand = useCallback(
        (rowId: string) => {
            setExpandedRow((prev) => (prev === rowId ? undefined : rowId));
        },
        [],
    );

    const releaseVariables = useMemo(
        (): GiddReleaseListQueryVariables => ({
            ordering,
            page,
            pageSize,
            filters: expandObject<NonNullable<GiddReleaseListQueryVariables['filters']>>(
                filter,
                {},
            ),
        }),
        [ordering, page, pageSize, filter],
    );

    const {
        previousData: previousReleaseData,
        data: releaseData = previousReleaseData,
        loading: releaseLoading,
        error: releaseError,
        refetch: refetchReleases,
    } = useQuery<GiddReleaseListQuery, GiddReleaseListQueryVariables>(
        GIDD_RELEASE_LIST,
        { variables: releaseVariables },
    );

    const releases = releaseData?.giddReleases?.results;
    const totalReleaseCount = releaseData?.giddReleases?.totalCount ?? 0;

    const releaseIds = useMemo(
        () => releases?.map((release) => release.id),
        [releases],
    );

    const {
        data: runData,
        loading: runLoading,
        refetch: refetchRuns,
    } = useQuery<GiddReleaseRunsQuery, GiddReleaseRunsQueryVariables>(
        GIDD_RELEASE_RUNS,
        {
            skip: !releaseIds || releaseIds.length <= 0,
            variables: {
                releases: releaseIds,
                pageSize: MAX_RUNS,
            },
        },
    );

    const {
        data: liveReleaseData,
        refetch: refetchLiveRelease,
    } = useQuery<GiddLiveReleaseQuery>(GIDD_LIVE_RELEASE);
    const liveRelease = liveReleaseData?.giddLiveRelease;

    // NOTE: the live release changes only when a run completes, so refetch
    // once the publish run ends
    const wasPublishDisabled = useRef(publishDisabled);
    useEffect(
        () => {
            if (wasPublishDisabled.current && !publishDisabled) {
                refetchReleases();
                refetchRuns();
                refetchLiveRelease();
            }
            wasPublishDisabled.current = publishDisabled;
        },
        [publishDisabled, refetchReleases, refetchRuns, refetchLiveRelease],
    );

    const summaryByRelease = useMemo(
        () => {
            const runs = runData?.giddLogs?.results ?? [];
            const grouped = listToGroupList(
                runs.filter((run) => isDefined(run.release)),
                (run) => run.release?.id as string,
            );
            const now = Date.now();
            return Object.fromEntries(
                Object.entries(grouped).map(([releaseId, releaseRuns]): [
                    string,
                    ReleaseSummary,
                ] => {
                    // NOTE: runs are ordered newest first
                    const successes = releaseRuns.filter((run) => run.status === 'SUCCESS');
                    const firstSuccess = successes[successes.length - 1];
                    const firstPublishedAt = firstSuccess?.completedAt ?? firstSuccess?.triggeredAt;
                    return [releaseId, {
                        runs: releaseRuns,
                        lastRun: releaseRuns[0],
                        firstSuccess,
                        windowOpen: !firstPublishedAt
                            || now - new Date(firstPublishedAt).getTime() < REPUBLISH_WINDOW_MS,
                    }];
                }),
            );
        },
        [runData],
    );

    const getSummary = useCallback(
        (releaseId: string): ReleaseSummary => summaryByRelease[releaseId] ?? {
            runs: [],
            lastRun: undefined,
            firstSuccess: undefined,
            windowOpen: true,
        },
        [summaryByRelease],
    );

    const runColumns = useMemo(
        () => ([
            createTextColumn<RunFields, string>(
                'status',
                'Result',
                (run) => runStatusLabel[run.status ?? ''] ?? run.status,
            ),
            createDateTimeColumn<RunFields, string>(
                'triggered_at',
                'Started',
                (run) => run.triggeredAt,
            ),
            createTextColumn<RunFields, string>(
                'triggered_by',
                'Triggered by',
                (run) => run.triggeredBy?.fullName,
            ),
            createTextColumn<RunFields, string>(
                'duration',
                'Duration',
                (run) => {
                    const seconds = getDurationInSeconds(run);
                    return isDefined(seconds) ? formatElapsedTime(seconds) : undefined;
                },
            ),
        ]),
        [],
    );

    const rowModifier = useTableRowExpansion<ReleaseFields, string>(
        expandedRow,
        ({ datum }) => {
            const { runs } = getSummary(datum.id);
            if (runs.length <= 0) {
                return <Message message="No runs yet" />;
            }
            return (
                <Table
                    data={runs}
                    keySelector={runKeySelector}
                    columns={runColumns}
                />
            );
        },
    );

    const columns = useMemo(
        () => ([
            createExpandColumn<ReleaseFields, string>(
                'expand-button',
                '',
                handleRowExpand,
                expandedRow,
                {
                    columnWidth: EXPAND_COLUMN_WIDTH,
                    columnStretch: false,
                },
            ),
            createTextColumn<ReleaseFields, string>(
                'name',
                'Release',
                (release) => (release.isLive ? `${release.name} (Live)` : release.name),
                { sortable: true },
                'large',
            ),
            createTextColumn<ReleaseFields, string>(
                'version',
                'Version',
                (release) => release.version,
                { sortable: true },
                'small',
            ),
            createDateColumn<ReleaseFields, string>(
                'release_date',
                'Release date',
                (release) => release.releaseDate,
                { sortable: true },
            ),
            createTextColumn<ReleaseFields, string>(
                'status',
                'Status',
                (release) => (
                    isDefined(getSummary(release.id).firstSuccess) ? 'Published' : 'Draft'
                ),
                undefined,
                'small',
            ),
            createTextColumn<ReleaseFields, string>(
                'last_run',
                'Last run',
                (release) => {
                    const { lastRun } = getSummary(release.id);
                    if (!lastRun) {
                        return 'No runs yet';
                    }
                    const label = runStatusLabel[lastRun.status ?? ''] ?? lastRun.status;
                    return `${label}, ${formatDateTimeLong(lastRun.completedAt ?? lastRun.triggeredAt)}`;
                },
                undefined,
                'large',
            ),
            createTextColumn<ReleaseFields, string>(
                'created_by',
                'Created by',
                (release) => release.createdBy?.fullName,
            ),
            createTextColumn<ReleaseFields, string>(
                'first_published',
                'First published',
                (release) => {
                    const { firstSuccess } = getSummary(release.id);
                    if (!firstSuccess) {
                        return undefined;
                    }
                    const publishedAt = firstSuccess.completedAt ?? firstSuccess.triggeredAt;
                    return `${firstSuccess.triggeredBy?.fullName}, ${formatDate(publishedAt)}`;
                },
                undefined,
                'large',
            ),
            createCustomActionColumn<ReleaseFields, string, ActionProps>(
                ActionCell,
                (_, release) => {
                    const { windowOpen } = getSummary(release.id);
                    return {
                        id: release.id,
                        // NOTE: edit is always shown and disabled once the window closes
                        onEdit: giddPermission?.manage_release ? showReleaseForm : undefined,
                        disabled: !windowOpen,
                        children: giddPermission?.update_gidd_data && (
                            <QuickActionConfirmButton
                                name={release.id}
                                onConfirm={onPublish}
                                title="Publish release"
                                confirmationHeader="Publish release"
                                confirmLabel="Publish release"
                                cancelLabel="Cancel"
                                confirmationMessage={(
                                    <div className={styles.publishMessage}>
                                        <Row>
                                            <TextBlock
                                                label="Release"
                                                value={release.name}
                                            />
                                            <TextBlock
                                                label="Version"
                                                value={release.version}
                                            />
                                            <TextBlock
                                                label="Release date"
                                                value={formatDate(release.releaseDate)}
                                            />
                                        </Row>
                                        <p className={styles.info}>
                                            <IoInformationCircleOutline />
                                            <span>
                                                This starts a GIDD update run for this release.
                                            </span>
                                        </p>
                                        <p className={styles.info}>
                                            <IoInformationCircleOutline />
                                            <span>
                                                When the run succeeds, its data replaces the
                                                public GIDD data and this release becomes live.
                                                {liveRelease && liveRelease.id !== release.id && (
                                                    ` Until then, ${liveRelease.name} (${
                                                        liveRelease.version
                                                    }) stays live.`
                                                )}
                                            </span>
                                        </p>
                                        <p className={styles.info}>
                                            <IoInformationCircleOutline />
                                            <span>
                                                For one week after that first successful run
                                                you can edit and republish this release. After
                                                that it becomes read-only, and new figures need
                                                a new release.
                                            </span>
                                        </p>
                                        <p className={styles.note}>
                                            Only one publish run can run at a time.
                                            Other publish actions are unavailable
                                            until this one finishes.
                                        </p>
                                    </div>
                                )}
                                disabled={publishDisabled || !windowOpen}
                                transparent
                            >
                                <IoShareOutline />
                            </QuickActionConfirmButton>
                        ),
                    };
                },
                'action',
                '',
                undefined,
                2,
            ),
        ]),
        [
            handleRowExpand,
            expandedRow,
            getSummary,
            giddPermission?.manage_release,
            giddPermission?.update_gidd_data,
            showReleaseForm,
            onPublish,
            publishDisabled,
            liveRelease,
        ],
    );

    const loading = releaseLoading || runLoading;

    return (
        <Container
            compactContent
            heading="Releases"
            className={_cs(className, styles.container)}
            contentClassName={styles.content}
            headerActions={giddPermission?.manage_release && (
                <Button
                    name={undefined}
                    onClick={showReleaseForm}
                    variant="primary"
                    icons={<IoAdd />}
                >
                    New release
                </Button>
            )}
            description={(
                <ReleaseFilter
                    currentFilter={rawFilter}
                    initialFilter={initialFilter}
                    onFilterChange={setFilter}
                />
            )}
            footerContent={(
                <Pager
                    activePage={rawPage}
                    itemsCount={totalReleaseCount}
                    maxItemsPerPage={rawPageSize}
                    onActivePageChange={setPage}
                    onItemsPerPageChange={setPageSize}
                />
            )}
        >
            {loading && <Loading absolute />}
            {totalReleaseCount > 0 && (
                <SortContext.Provider value={sortState}>
                    <Table
                        className={styles.table}
                        data={releases}
                        keySelector={releaseKeySelector}
                        columns={columns}
                        rowModifier={rowModifier}
                        resizableColumn
                        fixedColumnWidth
                    />
                </SortContext.Provider>
            )}
            {!loading && (
                <TableMessage
                    errored={!!releaseError}
                    filtered={!hasNoData(filter)}
                    totalItems={totalReleaseCount}
                    emptyMessage="No releases found"
                    emptyMessageWithFilters="No releases found with applied filters"
                    errorMessage="Could not fetch releases"
                />
            )}
            {releaseFormShown && (
                <ReleaseFormModal
                    id={editableReleaseId}
                    onClose={hideReleaseForm}
                    onSuccess={refetchReleases}
                />
            )}
        </Container>
    );
}

export default ReleasesTable;
