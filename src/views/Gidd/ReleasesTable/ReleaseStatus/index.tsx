import React from 'react';
import {
    IoCheckmarkCircle,
    IoEllipse,
} from 'react-icons/io5';

import { GiddReleaseStatusEnum } from '#generated/types';

import styles from './styles.module.css';

export interface Props {
    status: GiddReleaseStatusEnum | null | undefined;
    statusDisplay: string | null | undefined;
}

function ReleaseStatus(props: Props) {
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

export default ReleaseStatus;
