import React from 'react';
import { _cs, isDefined } from '@togglecorp/fujs';
import {
    IoTriangle,
} from 'react-icons/io5';

import { Source_Type_Classification as SourceTypeClassification } from '#generated/types';

import styles from './styles.module.css';

const levelColor: Record<SourceTypeClassification, string> = {
    LEVEL_1: 'var(--color-success)',
    LEVEL_2: 'var(--color-warning)',
    LEVEL_3: 'var(--color-danger)',
};

export interface SymbolCellProps {
    className?: string | null | undefined;
    level?: SourceTypeClassification | null | undefined;
    label?: string | null | undefined;
}

function SymbolCell(props: SymbolCellProps) {
    const {
        className,
        level,
        label,
    } = props;

    return (
        <div className={_cs(styles.symbolDesign, className)}>
            {isDefined(level) && (
                <IoTriangle
                    style={{ color: levelColor[level] }}
                />
            )}
            {label}
        </div>
    );
}
export default SymbolCell;
