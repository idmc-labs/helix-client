import React from 'react';
import { _cs } from '@togglecorp/fujs';
import {
    IoTriangle,
} from 'react-icons/io5';

import styles from './styles.module.css';

export interface SymbolCellProps {
    className?: string | null | undefined;
    sourcesData?: string | null | undefined;
}

function SymbolCell(props: SymbolCellProps) {
    const {
        className,
        sourcesData,
    } = props;

    return (
        <div className={_cs(styles.symbolDesign, className)}>
            {sourcesData === 'Low' && (
                <IoTriangle
                    style={{ color: 'var(--color-danger)' }}
                />
            )}
            {sourcesData === 'Medium' && (
                <IoTriangle
                    style={{ color: 'var(--color-warning)' }}
                />
            )}
            {sourcesData === 'High' && (
                <IoTriangle
                    style={{ color: 'var(--color-success)' }}
                />
            )}
            {sourcesData}
        </div>
    );
}
export default SymbolCell;
