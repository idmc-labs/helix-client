import React, {
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import { gql, useQuery, useMutation } from '@apollo/client';
import { getOperationName } from 'apollo-link';
import { _cs, isDefined, listToGroupList } from '@togglecorp/fujs';
import {
    Table,
    Pager,
    Button,
    Chip,
    SortContext,
    createExpandColumn,
    useTableRowExpansion,
} from '@togglecorp/toggle-ui';
import {
    IoShareOutline,
    IoAdd,
    IoDownloadOutline,
    IoInformationCircleOutline,
    IoCheckmarkCircle,
    IoEllipse,
} from 'react-icons/io5';

import TableMessage from '#components/TableMessage';
import Container from '#components/Container';
import Loading from '#components/Loading';
import Message from '#components/Message';
import Row from '#components/Row';
import TextBlock from '#components/TextBlock';
import { formatDate } from '#components/DateTime';
import DomainContext from '#components/DomainContext';
import NotificationContext from '#components/NotificationContext';
import { DOWNLOADS_COUNT } from '#components/Navbar/Downloads';
import ActionCell, { ActionProps } from '#components/tableHelpers/Action';
import QuickActionConfirmButton from '#components/QuickActionConfirmButton';
import {
    createTextColumn,
    createDateColumn,
    createDateTimeColumn,
    createCustomActionColumn,
    EXPAND_COLUMN_WIDTH,
} from '#components/tableHelpers';
import { diff, hasNoData, formatElapsedTime } from '#utils/common';
import useFilterState from '#hooks/useFilterState';
import useModalState from '#hooks/useModalState';
import { PurgeNull } from '#types';
import {
    GiddReleaseListQuery,
    GiddReleaseListQueryVariables,
    GiddReleaseRunsQuery,
    GiddReleaseRunsQueryVariables,
    GiddLiveReleaseQuery,
    ExportGiddUpdatedDisplacementsMutation,
    ExportGiddUpdatedDisplacementsMutationVariables,
} from '#generated/types';

import ReleaseFormModal from '../ReleaseFormModal';
import ReleaseFilter from './ReleaseFilter';
import styles from './styles.module.css';

const downloadsCountQueryName = getOperationName(DOWNLOADS_COUNT);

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
                status
                statusDisplay
                canEditMetadata
                canPublishData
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
    query GiddReleaseRuns($releases: [ID!]) {
        giddLogs(
            filters: { releases: $releases },
            ordering: "-triggered_at",
            pageSize: 100,
        ) {
            results {
                id
                status
                statusDisplay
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

const GIDD_UPDATED_DISPLACEMENTS_DOWNLOAD = gql`
    mutation ExportGiddUpdatedDisplacements(
        $filters: UpdatedDisplacementExportFilterDataInputType!,
    ) {
        exportGiddUpdatedDisplacements(
            filters: $filters,
        ) {
            errors
            ok
        }
    }
`;

// ponytail: last run and first published are derived from the runs of the
// visible releases, capped at the server's max page size (100). Move these to
// fields on GiddReleaseType when the server exposes them.

type ReleaseFields = NonNullable<NonNullable<GiddReleaseListQuery['giddReleases']>['results']>[number];
type RunFields = NonNullable<NonNullable<GiddReleaseRunsQuery['giddLogs']>['results']>[number];

const releaseKeySelector = (item: ReleaseFields) => item.id;
const runKeySelector = (item: RunFields) => item.id;

interface ReleaseNameProps {
    title: string;
    isLive: boolean;
}

function ReleaseName(props: ReleaseNameProps) {
    const { title, isLive } = props;
    return (
        <div className={styles.releaseName}>
            {title}
            {isLive && (
                <Chip
                    className={styles.liveChip}
                    variant="accent"
                    label="Live"
                />
            )}
        </div>
    );
}

interface ReleaseStatusProps {
    status: ReleaseFields['status'];
    statusDisplay: string | null | undefined;
}

function ReleaseStatus(props: ReleaseStatusProps) {
    const { status, statusDisplay } = props;
    return (
        <div className={styles.releaseStatus}>
            {status === 'PUBLISHED'
                ? <IoCheckmarkCircle className={styles.publishedIcon} />
                : <IoEllipse className={styles.draftIcon} />}
            {statusDisplay}
        </div>
    );
}

interface RunResultProps {
    status: RunFields['status'];
    statusDisplay: string | null | undefined;
}

function RunResult(props: RunResultProps) {
    const { status, statusDisplay } = props;
    if (status === 'SUCCESS') {
        return <div className={styles.runResult}>Succeeded</div>;
    }
    if (status === 'FAILED') {
        return <div className={_cs(styles.runResult, styles.failedRun)}>Failed</div>;
    }
    return <div className={styles.runResult}>{statusDisplay}</div>;
}

interface ReleaseSummary {
    runs: RunFields[];
    lastRun: RunFields | undefined;
    firstSuccess: RunFields | undefined;
}

interface ReleasesTableProps {
    className?: string;
    onPublish: (releaseId: string) => void;
    // NOTE: saving the live release can start a run
    onReleaseSave: () => void;
    // NOTE: a publish run is in progress or being started
    publishDisabled: boolean;
}

function ReleasesTable(props: ReleasesTableProps) {
    const {
        className,
        onPublish,
        onReleaseSave,
        publishDisabled,
    } = props;

    const { user } = useContext(DomainContext);
    const giddPermission = user?.permissions?.gidd;

    const {
        notify,
        notifyGQLError,
    } = useContext(NotificationContext);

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
            filters: filter,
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
            variables: { releases: releaseIds },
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
            return Object.fromEntries(
                Object.entries(grouped).map(([releaseId, releaseRuns]): [
                    string,
                    ReleaseSummary,
                ] => {
                    // NOTE: runs are ordered newest first
                    const successes = releaseRuns.filter((run) => run.status === 'SUCCESS');
                    const firstSuccess = successes[successes.length - 1];
                    return [releaseId, {
                        runs: releaseRuns,
                        lastRun: releaseRuns[0],
                        firstSuccess,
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
        },
        [summaryByRelease],
    );

    const handleReleaseSave = useCallback(
        () => {
            refetchReleases();
            refetchRuns();
            refetchLiveRelease();
            onReleaseSave();
        },
        [refetchReleases, refetchRuns, refetchLiveRelease, onReleaseSave],
    );

    const [
        exportUpdatedDisplacements,
        { loading: exportingUpdatedDisplacements },
    ] = useMutation<
        ExportGiddUpdatedDisplacementsMutation,
        ExportGiddUpdatedDisplacementsMutationVariables
    >(
        GIDD_UPDATED_DISPLACEMENTS_DOWNLOAD,
        {
            refetchQueries: downloadsCountQueryName ? [downloadsCountQueryName] : undefined,
            onCompleted: (response) => {
                const { exportGiddUpdatedDisplacements: exportResponse } = response;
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

    const handleExport = useCallback(
        () => {
            exportUpdatedDisplacements({ variables: { filters: {} } });
        },
        [exportUpdatedDisplacements],
    );

    const runColumns = useMemo(
        () => ([
            {
                ...createTextColumn<RunFields, string>(
                    'status',
                    'Result',
                    (run) => run.statusDisplay,
                    undefined,
                    'small',
                ),
                cellRenderer: RunResult,
                cellRendererParams: (_: string, run: RunFields): RunResultProps => ({
                    status: run.status,
                    statusDisplay: run.statusDisplay,
                }),
            },
            createDateTimeColumn<RunFields, string>(
                'triggered_at',
                'Started',
                (run) => run.triggeredAt,
                undefined,
                'large',
            ),
            createTextColumn<RunFields, string>(
                'triggered_by',
                'Triggered by',
                (run) => run.triggeredBy?.fullName,
            ),
            createTextColumn<RunFields, string>(
                'duration',
                'Duration',
                (run) => (
                    run.completedAt
                        ? formatElapsedTime(diff(run.completedAt, run.triggeredAt))
                        : undefined
                ),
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
                    className={styles.runTable}
                    data={runs}
                    keySelector={runKeySelector}
                    columns={runColumns}
                    fixedColumnWidth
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
            {
                ...createTextColumn<ReleaseFields, string>(
                    'name',
                    'Release',
                    (release) => release.name,
                    { sortable: true },
                    'large',
                ),
                cellRenderer: ReleaseName,
                cellRendererParams: (_: string, release: ReleaseFields): ReleaseNameProps => ({
                    title: release.name,
                    isLive: release.isLive,
                }),
            },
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
            {
                ...createTextColumn<ReleaseFields, string>(
                    'status',
                    'Status',
                    (release) => release.statusDisplay,
                    undefined,
                    'medium-large',
                ),
                cellRenderer: ReleaseStatus,
                cellRendererParams: (_: string, release: ReleaseFields): ReleaseStatusProps => ({
                    status: release.status,
                    statusDisplay: release.statusDisplay,
                }),
            },
            createTextColumn<ReleaseFields, string>(
                'last_run',
                'Last run',
                (release) => getSummary(release.id).lastRun?.statusDisplay ?? 'No runs yet',
            ),
            createDateTimeColumn<ReleaseFields, string>(
                'last_run_at',
                'Last run at',
                (release) => {
                    const { lastRun } = getSummary(release.id);
                    return lastRun?.completedAt ?? lastRun?.triggeredAt;
                },
            ),
            createTextColumn<ReleaseFields, string>(
                'created_by',
                'Created by',
                (release) => release.createdBy?.fullName,
            ),
            createTextColumn<ReleaseFields, string>(
                'published_by',
                'Published by',
                (release) => getSummary(release.id).firstSuccess?.triggeredBy?.fullName,
            ),
            createDateColumn<ReleaseFields, string>(
                'first_published',
                'First published',
                (release) => {
                    const { firstSuccess } = getSummary(release.id);
                    return firstSuccess?.completedAt ?? firstSuccess?.triggeredAt;
                },
            ),
            createCustomActionColumn<ReleaseFields, string, ActionProps>(
                ActionCell,
                (_, release) => ({
                    id: release.id,
                    // NOTE: edit is always shown and disabled when the server locks it
                    onEdit: giddPermission?.manage_release ? showReleaseForm : undefined,
                    // NOTE: disabled only affects edit, not the children
                    disabled: !release.canEditMetadata,
                    children: (
                        <>
                            {release.canPublishData && (
                                <QuickActionConfirmButton
                                    name={undefined}
                                    onConfirm={handleExport}
                                    title="Export figures to be published"
                                    confirmationHeader="Confirm Export"
                                    confirmationMessage="This exports the figures that would be published if a release were published now. It does not change any published data. The file will arrive in your downloads."
                                    disabled={exportingUpdatedDisplacements}
                                    transparent
                                >
                                    <IoDownloadOutline />
                                </QuickActionConfirmButton>
                            )}
                            {release.canPublishData && giddPermission?.update_gidd_data && (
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
                                                    This starts a GIDD update run for
                                                    this release.
                                                </span>
                                            </p>
                                            <p className={styles.info}>
                                                <IoInformationCircleOutline />
                                                <span>
                                                    When the run succeeds, its data replaces
                                                    the public GIDD data and this release
                                                    becomes live.
                                                    {liveRelease
                                                        && liveRelease.id !== release.id && (
                                                        ` Until then, ${liveRelease.name} (${
                                                            liveRelease.version
                                                        }) stays live.`
                                                    )}
                                                </span>
                                            </p>
                                            <p className={styles.info}>
                                                <IoInformationCircleOutline />
                                                <span>
                                                    You can republish this release for one
                                                    week after its first successful run.
                                                    After that, new figures need a new
                                                    release. You can edit its details for
                                                    as long as it stays live.
                                                </span>
                                            </p>
                                            <p className={styles.note}>
                                                Only one publish run can run at a time.
                                                Other publish actions are unavailable
                                                until this one finishes.
                                            </p>
                                        </div>
                                    )}
                                    disabled={publishDisabled}
                                    transparent
                                >
                                    <IoShareOutline />
                                </QuickActionConfirmButton>
                            )}
                        </>
                    ),
                }),
                'action',
                '',
                undefined,
                3,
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
            handleExport,
            exportingUpdatedDisplacements,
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
                    onSuccess={handleReleaseSave}
                />
            )}
        </Container>
    );
}

export default ReleasesTable;
