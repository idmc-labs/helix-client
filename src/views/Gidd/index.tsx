import React, {
    useContext,
    useEffect,
    useCallback,
    useState,
} from 'react';
import {
    ConfirmButton,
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
} from '#generated/types';

import GiddSettings from './GiddSettings';
import StatusLogs, { STATUS_LOGS } from './StatusLogs';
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
    mutation UpdateData {
        giddUpdateData {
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
            refetchQueries: [statusLogsQueryName, pendingStatusLogsQueryName].filter(isDefined),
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
            updateData();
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
                        actions={giddPermission?.update_gidd_data && (
                            <ConfirmButton
                                name=""
                                disabled={createLoading || !allCompleted}
                                onConfirm={handleTrigger}
                                variant="primary"
                            >
                                {!allCompleted ? 'Updating GIDD' : 'Update GIDD'}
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
        </Tabs>
    );
}

export default Gidd;
