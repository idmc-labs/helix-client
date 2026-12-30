import React, {
    useEffect,
    useState,
} from 'react';
import {
    Tabs,
    TabList,
    Tab,
    TabPanel,
} from '@togglecorp/toggle-ui';
import { _cs, isDefined } from '@togglecorp/fujs';
import {
    gql,
    useQuery,
} from '@apollo/client';

import ReportsTable from '#components/tables/ReportsTable';
import PageHeader from '#components/PageHeader';
import Container from '#components/Container';
import {
    PendingGiddLogsQuery,
    PendingGiddLogsQueryVariables,
} from '#generated/types';

import GiddSettings from './GiddSettings';
import ActivityTable from './ActivityTable';
import ReleasesTable from './ReleasesTable';
import styles from './styles.module.css';

// NOTE: PublishReleaseModal refetches this query by name
const PENDING_STATUS_LOGS = gql`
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

type GiddTab = 'release' | 'reports' | 'activity';

interface GiddProps {
    className?: string;
}

function Gidd(props: GiddProps) {
    const { className } = props;

    const [activeTab, setActiveTab] = useState<GiddTab | undefined>('release');

    const {
        previousData,
        data = previousData,
        refetch: refetchPendingLogs,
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
                                name="activity"
                                className={_cs(styles.tab, activeTab === 'activity' && styles.active)}
                            >
                                Activity
                            </Tab>
                        </TabList>
                    </Container>
                </div>
                <div className={styles.mainContent}>
                    <PageHeader
                        title="GIDD"
                        actions={activeTab === 'release' && <GiddSettings />}
                    />
                    <TabPanel
                        name="release"
                        className={styles.tabPanel}
                    >
                        <ReleasesTable
                            className={styles.largeContainer}
                            onReleaseSave={refetchPendingLogs}
                            publishDisabled={!allCompleted}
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
                        name="activity"
                        className={styles.tabPanel}
                    >
                        <ActivityTable
                            className={styles.largeContainer}
                        />
                    </TabPanel>
                </div>
            </div>
        </Tabs>
    );
}

export default Gidd;
