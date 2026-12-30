import React from 'react';
import { IoCheckmarkCircle } from 'react-icons/io5';

import DateTime from '#components/DateTime';
import { diff, formatElapsedTime } from '#utils/common';
import { GiddStatusLogTypeEnum } from '#generated/types';

import styles from './styles.module.css';

interface Attempt {
    id: string;
    status?: GiddStatusLogTypeEnum | null;
    triggeredAt: string;
    completedAt?: string | null;
}

interface Props {
    attempts: Attempt[];
}

function PublishHistory(props: Props) {
    const { attempts } = props;

    return (
        <div className={styles.publishHistory}>
            <div className={styles.heading}>
                Publish history
            </div>
            {attempts.map((attempt) => (
                <div
                    key={attempt.id}
                    className={styles.attempt}
                >
                    <div className={styles.icon}>
                        {attempt.status === 'SUCCESS' && <IoCheckmarkCircle />}
                    </div>
                    <div className={styles.content}>
                        {attempt.status === 'SUCCESS' && (
                            <div className={styles.title}>
                                Published successfully
                            </div>
                        )}
                        {attempt.status === 'FAILED' && (
                            <div className={styles.failedTitle}>
                                Publish failed
                            </div>
                        )}
                        {attempt.status === 'PENDING' && (
                            <div className={styles.title}>
                                Publish in progress
                            </div>
                        )}
                        {attempt.completedAt && (
                            <div>
                                {`The process took ${formatElapsedTime(diff(attempt.completedAt, attempt.triggeredAt))}.`}
                            </div>
                        )}
                    </div>
                    <DateTime
                        className={styles.date}
                        value={attempt.completedAt ?? attempt.triggeredAt}
                        format="datetime"
                    />
                </div>
            ))}
        </div>
    );
}

export default PublishHistory;
