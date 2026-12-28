import React, { useMemo } from 'react';
import {
    Button,
    Modal,
    SortContext,
} from '@togglecorp/toggle-ui';

import Container from '#components/Container';
import FormActions from '#components/FormActions';
import Loading from '#components/Loading';
import useFigureTable from '#components/rawTables/useFigureTable';
import useFilterState from '#hooks/useFilterState';
import {
    ExtractionFigureListQueryVariables,
} from '#generated/types';

import styles from './styles.module.css';

const hiddenColumns = ['country' as const, 'select' as const, 'action' as const];

interface AffectedFiguresModalProps {
    householdSizeId: string;
    affectedFiguresCount: number;
    countryName: string;
    year: number;
    currentSize: number;
    newSize: number | undefined;
    disabled: boolean;
    onClose: () => void;
    onContinue: () => void;
}

function AffectedFiguresModal(props: AffectedFiguresModalProps) {
    const {
        householdSizeId,
        affectedFiguresCount,
        countryName,
        year,
        currentSize,
        newSize,
        disabled,
        onClose,
        onContinue,
    } = props;

    const {
        page,
        rawPage,
        setPage,
        ordering,
        sortState,
        pageSize,
        rawPageSize,
        setPageSize,
    } = useFilterState<NonNullable<ExtractionFigureListQueryVariables['filters']>>({
        filter: {},
        ordering: {
            name: 'household_size',
            direction: 'asc',
        },
    });

    const variables = useMemo(
        (): ExtractionFigureListQueryVariables => ({
            ordering,
            page,
            pageSize,
            filters: { householdSizeId },
        }),
        [ordering, page, pageSize, householdSizeId],
    );

    const {
        table,
        pager,
        exportButton,
    } = useFigureTable({
        filters: variables,
        hiddenColumns,
        page: rawPage,
        pageSize: rawPageSize,
        onPageChange: setPage,
        onPageSizeChange: setPageSize,
        openLinksInNewTab: true,
        pagerPageControlDisabled: true,
    });

    const impactMessage = `The AHHS for ${countryName} ${year} changes from ${currentSize} to ${newSize}. Each figure keeps its own household size, so these figures do not change.`;
    const figuresHeading = `Household figures for ${countryName} ${year} (${affectedFiguresCount})`;

    return (
        <Modal
            heading="Edit AHHS"
            onClose={onClose}
            size="large"
            freeHeight
            footer={(
                <FormActions>
                    <Button
                        name={undefined}
                        onClick={onClose}
                        disabled={disabled}
                    >
                        Back
                    </Button>
                    <Button
                        name={undefined}
                        variant="primary"
                        onClick={onContinue}
                        disabled={disabled}
                    >
                        Submit
                    </Button>
                </FormActions>
            )}
        >
            <div className={styles.content}>
                {disabled && <Loading absolute />}
                <p>
                    {impactMessage}
                </p>
                {/* NOTE: table must stay rendered, it triggers the figure query on mount */}
                <Container
                    className={styles.figures}
                    compactContent
                    heading={figuresHeading}
                    headerActions={exportButton}
                    footerContent={pager}
                >
                    <SortContext.Provider value={sortState}>
                        {table}
                    </SortContext.Provider>
                </Container>
            </div>
        </Modal>
    );
}

export default AffectedFiguresModal;
