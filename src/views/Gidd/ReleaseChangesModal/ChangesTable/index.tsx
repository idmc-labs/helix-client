import React from 'react';
import { Table } from '@togglecorp/toggle-ui';

import { createTextColumn } from '#components/tableHelpers';
import { GiddReleaseChangesQuery } from '#generated/types';

import styles from './styles.module.css';

type ChangeRow = NonNullable<GiddReleaseChangesQuery['giddRelease']>['revisions'][number];

const rowKeySelector = (row: ChangeRow) => row.id;

const columns = [
    createTextColumn<ChangeRow, string>(
        'iso3',
        'ISO3',
        (row) => row.country.iso3 ?? '-',
        undefined,
        'small',
    ),
    createTextColumn<ChangeRow, string>(
        'country',
        'Country',
        (row) => row.country.idmcShortName ?? '-',
        undefined,
        'medium-large',
    ),
    createTextColumn<ChangeRow, string>(
        'region',
        'Geographical region',
        (row) => row.country.geographicalGroup?.name ?? '-',
        undefined,
        'medium-large',
    ),
    createTextColumn<ChangeRow, string>(
        'year',
        'Year',
        (row) => row.year.toString(),
        undefined,
        'small',
    ),
    createTextColumn<ChangeRow, string>(
        'cause',
        'Figure cause',
        (row) => row.causeDisplay,
    ),
    createTextColumn<ChangeRow, string>(
        'category',
        'Figure category',
        (row) => row.categoryDisplay,
        undefined,
        'medium-large',
    ),
];

interface Props {
    rows: ChangeRow[];
}

function ChangesTable(props: Props) {
    const { rows } = props;

    return (
        <div className={styles.changesTable}>
            <Table
                className={styles.table}
                data={rows}
                keySelector={rowKeySelector}
                columns={columns}
                fixedColumnWidth
            />
        </div>
    );
}

export default ChangesTable;
