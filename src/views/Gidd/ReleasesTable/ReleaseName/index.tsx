import React from 'react';
import { Chip } from '@togglecorp/toggle-ui';

import styles from './styles.module.css';

export interface Props {
    title: string;
    isLive: boolean;
}

function ReleaseName(props: Props) {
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

export default ReleaseName;
