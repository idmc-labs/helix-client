import React, {
    useContext,
    useEffect,
    useCallback,
    useState,
} from 'react';
import {
    Button,
    ConfirmButton,
    SelectInput,
    useBooleanState,
    Tabs,
    TabList,
    Tab,
    TabPanel,
} from '@togglecorp/toggle-ui';
import { getOperationName } from 'apollo-link';
import { _cs, isDefined } from '@togglecorp/fujs';
import {
    gql,
    useLazyQuery,
    useMutation,
    useQuery,
} from '@apollo/client';

import ReportsTable from '#components/tables/ReportsTable';
import PageHeader from '#components/PageHeader';
import Message from '#components/Message';
import Container from '#components/Container';
import NotificationContext from '#components/NotificationContext';
import DomainContext from '#components/DomainContext';
import {
    UpdateDataMutation,
    UpdateDataMutationVariables,
    PendingGiddLogsQuery,
    PendingGiddLogsQueryVariables,
    GiddReleaseOptionsQuery,
} from '#generated/types';

import GiddSettings from './GiddSettings';
import StatusLogs, { STATUS_LOGS } from './StatusLogs';
import NewReleaseModal from './NewReleaseModal';
import styles from './styles.module.css';

// NOTE: exporting this so that other requests can refetch this request
export const PENDING_STATUS_LOGS = gql`
    query PendingGiddLogs {
        giddLogs(ordering: "-triggered_at", page: 1) {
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
            }
        }
    }
`;

const statusLogsQueryName = getOperationName(STATUS_LOGS);
const pendingStatusLogsQueryName = getOperationName(PENDING_STATUS_LOGS);

// NOTE: not filtering by isLive so the live release can be republished
// within its one-week window; the server refuses releases outside it
const GIDD_RELEASE_OPTIONS = gql`
    query GiddReleaseOptions {
        giddReleases(ordering: "-created_at", pageSize: 50) {
            results {
                id
                name
                version
            }
        }
    }
`;

type ReleaseOption = NonNullable<NonNullable<GiddReleaseOptionsQuery['giddReleases']>['results']>[number];
const releaseKeySelector = (item: ReleaseOption) => item.id;
const releaseLabelSelector = (item: ReleaseOption) => `${item.name} (${item.version})`;

const UPDATE_DATA = gql`
    mutation UpdateData($releaseId: ID!) {
        giddUpdateData(releaseId: $releaseId) {
            ok
            errors
            result {
                id
                status
                completedAt
                statusDisplay
                triggeredAt
                triggeredBy {
                    id
                    fullName
                }
            }
        }
    }
`;

type GiddTab = 'release' | 'reports' | 'status-log';

interface GiddProps {
    className?: string;
}

function Gidd(props: GiddProps) {
    const { className } = props;

    const {
        notify,
        notifyGQLError,
    } = useContext(NotificationContext);

    const { user } = useContext(DomainContext);
    const giddPermission = user?.permissions?.gidd;

    const [activeTab, setActiveTab] = useState<GiddTab | undefined>('reports');

    const [newReleaseModalShown, showNewReleaseModal, hideNewReleaseModal] = useBooleanState(false);

    const [selectedReleaseId, setSelectedReleaseId] = useState<string | undefined>();

    const {
        data: releaseOptionsData,
        loading: releaseOptionsLoading,
        refetch: refetchReleaseOptions,
    } = useQuery<GiddReleaseOptionsQuery>(GIDD_RELEASE_OPTIONS, {
        skip: !giddPermission?.update_gidd_data,
    });
    const releaseOptions = releaseOptionsData?.giddReleases?.results;
    // NOTE: default to the latest release until the user picks one
    const releaseId = selectedReleaseId ?? releaseOptions?.[0]?.id;

    const [
        start,
        {
            previousData,
            data = previousData,
            stopPolling,
        },
    ] = useLazyQuery<PendingGiddLogsQuery, PendingGiddLogsQueryVariables>(PENDING_STATUS_LOGS, {
        pollInterval: 5_000,
        // NOTE: onCompleted is only called once if the following option is not set
        // https://github.com/apollographql/apollo-client/issues/5531
        notifyOnNetworkStatusChange: true,
        fetchPolicy: 'network-only',
    });

    const logs = data?.giddLogs?.results;
    const lastLog = logs?.[0];

    const noLog = isDefined(logs) && logs.length <= 0;

    const allCompleted = noLog || (isDefined(lastLog) && (lastLog.status === 'SUCCESS' || lastLog.status === 'FAILED'));

    // NOTE: initially fetch query then continue polling until the count is zero
    // This request can be fetched by other requests which will start the
    // polling as well
    useEffect(
        () => {
            if (!allCompleted) {
                start();
            } else if (stopPolling) {
                stopPolling();
            }
        },
        [allCompleted, start, stopPolling],
    );

    const [
        updateData,
        { loading: createLoading },
    ] = useMutation<UpdateDataMutation, UpdateDataMutationVariables>(
        UPDATE_DATA,
        {
            refetchQueries: [
                statusLogsQueryName,
                pendingStatusLogsQueryName,
                getOperationName(GIDD_RELEASE_OPTIONS),
            ].filter(isDefined),
            onCompleted: (response) => {
                const { giddUpdateData: giddUpdateDataRes } = response;
                if (!giddUpdateDataRes) {
                    return;
                }
                const { errors, result } = giddUpdateDataRes;
                if (errors) {
                    notifyGQLError(errors);
                }
                if (result) {
                    notify({
                        children: 'GIDD update started successfully!',
                        variant: 'success',
                    });
                }
            },
            onError: (errors) => {
                notify({
                    children: errors.message,
                    variant: 'error',
                });
            },
        },
    );

    const handleTrigger = useCallback(
        () => {
            if (releaseId) {
                updateData({ variables: { releaseId } });
            }
        }, [updateData, releaseId],
    );

    return (
        <Tabs
            value={activeTab}
            onChange={setActiveTab}
        >
            <div className={_cs(styles.gidd, className)}>
                <div className={styles.navContent}>
                    <Container
                        heading="Sections"
                        className={styles.sectionsContainer}
                        contentClassName={styles.sectionsContent}
                    >
                        <TabList className={styles.tabList}>
                            <Tab
                                name="release"
                                className={_cs(styles.tab, activeTab === 'release' && styles.active)}
                            >
                                Releases
                            </Tab>
                            <Tab
                                name="reports"
                                className={_cs(styles.tab, activeTab === 'reports' && styles.active)}
                            >
                                Reports
                            </Tab>
                            <Tab
                                name="status-log"
                                className={_cs(styles.tab, activeTab === 'status-log' && styles.active)}
                            >
                                Status Logs
                            </Tab>
                        </TabList>
                    </Container>
                </div>
                <div className={styles.mainContent}>
                    <PageHeader
                        title="GIDD"
                        actions={giddPermission?.update_gidd_data && (
                            <ConfirmButton
                                name=""
                                disabled={
                                    createLoading
                                    || !allCompleted
                                    || releaseOptionsLoading
                                    || !releaseOptions?.length
                                }
                                title={!releaseOptions?.length ? 'Create a release first' : undefined}
                                onConfirm={handleTrigger}
                                confirmationMessage={(
                                    <SelectInput
                                        label="Release *"
                                        name="releaseId"
                                        options={releaseOptions}
                                        value={releaseId}
                                        onChange={setSelectedReleaseId}
                                        keySelector={releaseKeySelector}
                                        labelSelector={releaseLabelSelector}
                                        nonClearable
                                    />
                                )}
                                variant="primary"
                            >
                                {!allCompleted ? 'Publishing Release' : 'Publish Release'}
                            </ConfirmButton>
                        )}
                    />
                    <TabPanel
                        name="release"
                        className={styles.tabPanel}
                    >
                        <Container
                            heading="Releases"
                            className={styles.largeContainer}
                            headerActions={giddPermission?.manage_release && (
                                <Button
                                    name={undefined}
                                    onClick={showNewReleaseModal}
                                    variant="primary"
                                >
                                    New release
                                </Button>
                            )}
                        >
                            <Message message="Page under development." />
                        </Container>
                    </TabPanel>
                    <TabPanel
                        name="reports"
                        className={styles.tabPanel}
                    >
                        <ReportsTable
                            title="GIDD Reports"
                            className={styles.largeContainer}
                            isGiddReport
                        />
                        <ReportsTable
                            title="Reports with Public Figure Analysis"
                            className={styles.largeContainer}
                            isPfaVisibleInGidd
                        />
                    </TabPanel>
                    <TabPanel
                        name="status-log"
                        className={styles.tabPanel}
                    >
                        <StatusLogs
                            className={styles.largeContainer}
                        />
                    </TabPanel>
                </div>
                <div className={styles.sideContent}>
                    <div className={styles.stickyContainer}>
                        <GiddSettings />
                    </div>
                </div>
            </div>
            {newReleaseModalShown && (
                <NewReleaseModal
                    onClose={hideNewReleaseModal}
                    onSuccess={refetchReleaseOptions}
                />
            )}
        </Tabs>
    );
}

export default Gidd;
