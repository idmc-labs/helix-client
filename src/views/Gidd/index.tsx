import React, {
    useContext,
    useEffect,
    useCallback,
    useState,
} from 'react';
import {
    Tabs,
    TabList,
    Tab,
    TabPanel,
} from '@togglecorp/toggle-ui';
import { getOperationName } from 'apollo-link';
import { _cs, isDefined } from '@togglecorp/fujs';
import {
    gql,
    useQuery,
    useMutation,
} from '@apollo/client';

import ReportsTable from '#components/tables/ReportsTable';
import PageHeader from '#components/PageHeader';
import Container from '#components/Container';
import NotificationContext from '#components/NotificationContext';
import {
    UpdateDataMutation,
    UpdateDataMutationVariables,
    PendingGiddLogsQuery,
    PendingGiddLogsQueryVariables,
} from '#generated/types';

import GiddSettings from './GiddSettings';
import StatusLogs, { STATUS_LOGS } from './StatusLogs';
import ReleasesTable, { GIDD_RELEASE_RUNS } from './ReleasesTable';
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

    const [activeTab, setActiveTab] = useState<GiddTab | undefined>('release');

    const {
        previousData,
        data = previousData,
        startPolling,
        stopPolling,
    } = useQuery<PendingGiddLogsQuery, PendingGiddLogsQueryVariables>(PENDING_STATUS_LOGS, {
        // NOTE: onCompleted is only called once if the following option is not set
        // https://github.com/apollographql/apollo-client/issues/5531
        notifyOnNetworkStatusChange: true,
        fetchPolicy: 'network-only',
    });

    const logs = data?.giddLogs?.results;
    const lastLog = logs?.[0];

    const noLog = isDefined(logs) && logs.length <= 0;

    const allCompleted = noLog || (isDefined(lastLog) && (lastLog.status === 'SUCCESS' || lastLog.status === 'FAILED'));

    // NOTE: poll while a run is in progress. A publish refetches this query,
    // which turns allCompleted false and starts polling again.
    // Polling is controlled explicitly as re-calling a lazy query's execute
    // function does not restart polling after stopPolling in apollo 3.5
    useEffect(
        () => {
            if (allCompleted) {
                stopPolling();
            } else {
                startPolling(5_000);
            }
        },
        [allCompleted, startPolling, stopPolling],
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
                getOperationName(GIDD_RELEASE_RUNS),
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

    const handlePublish = useCallback(
        (releaseId: string) => {
            updateData({ variables: { releaseId } });
        }, [updateData],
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
                    />
                    <TabPanel
                        name="release"
                        className={styles.tabPanel}
                    >
                        <ReleasesTable
                            className={styles.largeContainer}
                            onPublish={handlePublish}
                            publishDisabled={createLoading || !allCompleted}
                        />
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
        </Tabs>
    );
}

export default Gidd;
