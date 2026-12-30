import React from 'react';

import DateTime from '#components/DateTime';

import styles from './styles.module.css';

export interface Props {
    label: string;
    date: string | null | undefined;
}

function LastPublishAttempt(props: Props) {
    const { label, date } = props;

    return (
        <div>
            {label}
            {date && (
                <div className={styles.date}>
                    <DateTime
                        value={date}
                        format="datetime"
                    />
                </div>
            )}
        </div>
    );
}

export default LastPublishAttempt;
