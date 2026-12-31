import React from 'react';
import {
    IoCheckmarkCircle,
    IoCloseCircle,
    IoEllipse,
} from 'react-icons/io5';

import { GiddReleaseStatusEnum, GiddStatusLogTypeEnum } from '#generated/types';

import styles from './styles.module.css';

export interface Props {
    status: GiddStatusLogTypeEnum | GiddReleaseStatusEnum | null | undefined;
    statusDisplay: string | null | undefined;
}

function PublishStatus(props: Props) {
    const { status, statusDisplay } = props;
    let icon;
    if (status === 'SUCCESS' || status === 'PUBLISHED') {
        icon = <IoCheckmarkCircle className={styles.successIcon} />;
    } else if (status === 'FAILED') {
        icon = <IoCloseCircle className={styles.failedIcon} />;
    } else {
        icon = <IoEllipse className={styles.pendingIcon} />;
    }
    return (
        <div className={styles.publishStatus}>
            {icon}
            {statusDisplay}
        </div>
    );
}

export default PublishStatus;
