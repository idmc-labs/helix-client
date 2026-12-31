import React from 'react';
import { Button } from '@togglecorp/toggle-ui';
import { IoAdd } from 'react-icons/io5';

export function getChangesLabel(count: number) {
    return `${count} ${count === 1 ? 'change' : 'changes'}`;
}

export interface Props {
    releaseId: string;
    count: number;
    canEdit: boolean;
    onClick: (releaseId: string) => void;
}

function ReleaseChanges(props: Props) {
    const {
        releaseId,
        count,
        canEdit,
        onClick,
    } = props;

    if (count <= 0 && !canEdit) {
        return <>-</>;
    }

    return (
        <Button
            name={releaseId}
            onClick={onClick}
            icons={count > 0 ? undefined : <IoAdd />}
            title={count > 0 ? 'View changes' : 'Add changes'}
            variant="primary"
            transparent
            compact
        >
            {count > 0 ? getChangesLabel(count) : 'Add changes'}
        </Button>
    );
}

export default ReleaseChanges;
