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
import {
    IoEyeOutline,
    IoShareOutline,
    IoAdd,
} from 'react-icons/io5';

import TableMessage from '#components/TableMessage';
import Container from '#components/Container';
import Loading from '#components/Loading';
import Message from '#components/Message';
import { formatDate } from '#components/DateTime';
import DomainContext from '#components/DomainContext';
import ActionCell, { ActionProps } from '#components/tableHelpers/Action';
import QuickActionButton from '#components/QuickActionButton';
import {
    createTextColumn,
    createDateColumn,
    createDateTimeColumn,
    createCustomActionColumn,
    EXPAND_COLUMN_WIDTH,
} from '#components/tableHelpers';
import { hasNoData } from '#utils/common';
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

import PublishReleaseModal from '../PublishReleaseModal';
import PublishStatus, { Props as PublishStatusProps } from '../PublishStatus';
import ReleaseChangesModal from '../ReleaseChangesModal';
import ReleaseFormModal from '../ReleaseFormModal';
import ReleaseName, { Props as ReleaseNameProps } from '../ReleaseName';
import PublishHistory from './PublishHistory';
import ReleaseChanges, { Props as ReleaseChangesProps } from './ReleaseChanges';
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
                isVisibleInGidd
                status
                statusDisplay
                canEditMetadata
                canPublishData
                canEditRevisions
                revisionNote
                revisions {
                    id
                }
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

const GIDD_RELEASE_RUNS = gql`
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

type ReleaseFields = NonNullable<NonNullable<GiddReleaseListQuery['giddReleases']>['results']>[number];

const releaseKeySelector = (item: ReleaseFields) => item.id;

interface ReleasesTableProps {
    className?: string;
    publishDisabled: boolean;
}

function ReleasesTable(props: ReleasesTableProps) {
    const {
        className,
        publishDisabled,
    } = props;

    const { user } = useContext(DomainContext);
    const giddPermission = user?.permissions?.gidd;
    const canManageRelease = !!giddPermission?.manage_release;

    const canEditDetails = useCallback(
        (release: ReleaseFields) => canManageRelease && release.canEditMetadata,
        [canManageRelease],
    );

    const canEditChanges = useCallback(
        (release: ReleaseFields) => canManageRelease && release.canEditRevisions,
        [canManageRelease],
    );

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

    const [
        publishModalShown,
        publishReleaseId,
        showPublishModal,
        hidePublishModal,
    ] = useModalState();

    const [
        changesModalShown,
        changesReleaseId,
        showChangesModal,
        hideChangesModal,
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
        error: runError,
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

    const runsByRelease = useMemo(
        () => listToGroupList(
            runData?.giddLogs?.results?.filter((run) => isDefined(run.release)) ?? [],
            (run) => run.release?.id as string,
        ),
        [runData],
    );

    const rowModifier = useTableRowExpansion<ReleaseFields, string>(
        expandedRow,
        ({ datum }) => {
            if (runError) {
                return <Message message="Could not load publish history" />;
            }
            const runs = runsByRelease[datum.id];
            if (!runs) {
                return <Message message="Not published yet" />;
            }
            return <PublishHistory attempts={runs} />;
        },
    );

    const columns = useMemo(
        () => ([
            {
                ...createExpandColumn<ReleaseFields, string>(
                    'expand-button',
                    '',
                    handleRowExpand,
                    expandedRow,
                    {
                        columnWidth: EXPAND_COLUMN_WIDTH,
                        columnStretch: false,
                    },
                ),
                cellRendererParams: (rowId: string) => ({
                    className: runsByRelease[rowId]
                        ? undefined
                        : styles.hiddenExpandButton,
                    rowId,
                    onClick: handleRowExpand,
                    expanded: rowId === expandedRow,
                }),
            },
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
                    'medium',
                ),
                cellRenderer: PublishStatus,
                cellRendererParams: (_: string, release: ReleaseFields): PublishStatusProps => ({
                    status: release.status,
                    statusDisplay: release.statusDisplay,
                }),
            },
            {
                ...createTextColumn<ReleaseFields, string>(
                    'changes',
                    'Changes',
                    () => undefined,
                    undefined,
                    'medium-large',
                ),
                cellRenderer: ReleaseChanges,
                cellRendererParams: (_: string, release: ReleaseFields): ReleaseChangesProps => ({
                    releaseId: release.id,
                    count: release.revisions.length,
                    canEdit: canEditChanges(release),
                    onClick: showChangesModal,
                }),
            },
            {
                ...createTextColumn<ReleaseFields, string>(
                    'last_publish_attempt',
                    'Last publish attempt',
                    () => undefined,
                    undefined,
                    'medium-large',
                ),
                cellRenderer: PublishStatus,
                cellRendererParams: (_: string, release: ReleaseFields): PublishStatusProps => {
                    if (runError) {
                        return { status: undefined, statusDisplay: 'Could not load' };
                    }
                    const lastRun = runsByRelease[release.id]?.[0];
                    if (!lastRun) {
                        return {
                            status: undefined,
                            statusDisplay: release.status === 'DRAFT' ? 'Not published yet' : '-',
                        };
                    }
                    return {
                        status: lastRun.status,
                        statusDisplay: lastRun.statusDisplay,
                    };
                },
            },
            createDateTimeColumn<ReleaseFields, string>(
                'last_attempt_date',
                'Last attempt date',
                (release) => {
                    const lastRun = runsByRelease[release.id]?.[0];
                    return lastRun?.completedAt ?? lastRun?.triggeredAt;
                },
            ),
            createTextColumn<ReleaseFields, string>(
                'created_by',
                'Created by',
                (release) => release.createdBy?.fullName ?? 'Backfilled',
            ),
            createTextColumn<ReleaseFields, string>(
                'first_published',
                'First published',
                (release) => {
                    if (runError) {
                        return 'Could not load';
                    }
                    // NOTE: runs are sorted from latest to oldest
                    const firstSuccess = runsByRelease[release.id]
                        ?.filter((run) => run.status === 'SUCCESS')
                        .pop();
                    if (!firstSuccess) {
                        return '-';
                    }
                    const publishedAt = firstSuccess.completedAt ?? firstSuccess.triggeredAt;
                    return [
                        firstSuccess.triggeredBy?.fullName,
                        formatDate(new Date(publishedAt)),
                    ].filter(isDefined).join(', ');
                },
                undefined,
                'large',
            ),
            createCustomActionColumn<ReleaseFields, string, ActionProps>(
                ActionCell,
                (_, release) => {
                    const canEdit = canEditDetails(release);
                    return {
                        id: release.id,
                        onEdit: canEdit ? showReleaseForm : undefined,
                        children: (
                            <>
                                {!canEdit && (
                                    <QuickActionButton
                                        name={release.id}
                                        onClick={showReleaseForm}
                                        title="View release"
                                        transparent
                                    >
                                        <IoEyeOutline />
                                    </QuickActionButton>
                                )}
                                {release.canPublishData && giddPermission?.update_gidd_data && (
                                    <QuickActionButton
                                        name={release.id}
                                        onClick={showPublishModal}
                                        title="Publish release"
                                        disabled={publishDisabled}
                                        transparent
                                    >
                                        <IoShareOutline />
                                    </QuickActionButton>
                                )}
                            </>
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
            runsByRelease,
            runError,
            canEditDetails,
            canEditChanges,
            giddPermission?.update_gidd_data,
            showReleaseForm,
            showPublishModal,
            publishDisabled,
            showChangesModal,
        ],
    );

    const releaseToChange = releases?.find((release) => release.id === changesReleaseId);
    const releaseInForm = releases?.find((release) => release.id === editableReleaseId);
    const releaseToPublish = releases?.find((release) => release.id === publishReleaseId);

    const loading = releaseLoading || runLoading;

    return (
        <Container
            compactContent
            heading="Releases"
            className={_cs(className, styles.container)}
            contentClassName={styles.content}
            headerActions={canManageRelease && (
                <Button
                    name={undefined}
                    onClick={showReleaseForm}
                    variant="primary"
                    icons={<IoAdd />}
                >
                    Add Release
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
                    readOnly={!!releaseInForm && !canEditDetails(releaseInForm)}
                    onClose={hideReleaseForm}
                    onSuccess={refetchReleases}
                />
            )}
            {changesModalShown && releaseToChange && (
                <ReleaseChangesModal
                    release={releaseToChange}
                    canEdit={canEditChanges(releaseToChange)}
                    onClose={hideChangesModal}
                    onSuccess={refetchReleases}
                />
            )}
            {publishModalShown && releaseToPublish && (
                <PublishReleaseModal
                    release={releaseToPublish}
                    liveRelease={liveRelease}
                    publishDisabled={publishDisabled}
                    onClose={hidePublishModal}
                />
            )}
        </Container>
    );
}

export default ReleasesTable;
