import React, { useCallback, useState } from 'react';
import { gql, useQuery } from '@apollo/client';
import { Button, Modal } from '@togglecorp/toggle-ui';

import FormActions from '#components/FormActions';
import Loading from '#components/Loading';
import NonFieldError from '#components/NonFieldError';
import Row from '#components/Row';
import TextBlock from '#components/TextBlock';
import {
    GiddReleaseChangesQuery,
    GiddReleaseChangesQueryVariables,
    GiddReleaseListQuery,
} from '#generated/types';

import ReleaseChangesForm from '../ReleaseChangesForm';
import ReleaseName from '../ReleaseName';
import ChangesTable from './ChangesTable';
import styles from './styles.module.css';

const GIDD_RELEASE_CHANGES = gql`
    query GiddReleaseChanges($id: ID!) {
        giddRelease(id: $id) {
            id
            revisionNote
            revisions {
                id
                year
                causeDisplay
                categoryDisplay
                country {
                    id
                    iso3
                    idmcShortName
                    geographicalGroup {
                        id
                        name
                    }
                }
            }
        }
    }
`;

type Release = NonNullable<NonNullable<GiddReleaseListQuery['giddReleases']>['results']>[number];

interface Props {
    release: Pick<Release, 'id' | 'name' | 'version' | 'isLive' | 'isVisibleInGidd' | 'statusDisplay' | 'revisionNote' | 'revisions'>;
    canEdit: boolean;
    onClose: () => void;
    onSuccess: () => void;
}

function ReleaseChangesModal(props: Props) {
    const {
        release,
        canEdit,
        onClose,
        onSuccess,
    } = props;

    const {
        previousData,
        data = previousData,
        loading,
        error,
        refetch,
    } = useQuery<GiddReleaseChangesQuery, GiddReleaseChangesQueryVariables>(
        GIDD_RELEASE_CHANGES,
        {
            variables: { id: release.id },
            // NOTE: the releases list caches the revisions with only their ids.
            // Sharing the cache would give this modal rows without a country.
            fetchPolicy: 'no-cache',
            nextFetchPolicy: 'no-cache',
            // NOTE: loading should also be set while refetching after a save
            notifyOnNetworkStatusChange: true,
        },
    );

    const savedRows = data?.giddRelease?.revisions;
    const savedCount = (savedRows ?? release.revisions).length;
    const savedNote = (data?.giddRelease ?? release).revisionNote ?? '';

    const [editing, setEditing] = useState(savedCount <= 0);

    const handleEdit = useCallback(
        () => setEditing(true),
        [],
    );

    const handleFormClose = useCallback(
        () => {
            if (savedCount > 0) {
                setEditing(false);
            } else {
                onClose();
            }
        },
        [savedCount, onClose],
    );

    const handleFormSuccess = useCallback(
        () => {
            setEditing(false);
            onSuccess();
            refetch();
        },
        [onSuccess, refetch],
    );

    // NOTE: only one modal is shown at a time
    if (canEdit && editing) {
        return (
            <ReleaseChangesForm
                release={release}
                savedCount={savedCount}
                savedNote={savedNote}
                onClose={handleFormClose}
                onSuccess={handleFormSuccess}
            />
        );
    }

    return (
        <Modal
            heading="Release Changes"
            onClose={onClose}
            size="large"
            className={styles.modal}
            bodyClassName={styles.body}
            footer={(
                <FormActions>
                    <Button
                        name={undefined}
                        onClick={onClose}
                    >
                        Close
                    </Button>
                    {canEdit && (
                        <Button
                            name={undefined}
                            variant="primary"
                            onClick={handleEdit}
                            disabled={loading || !!error}
                        >
                            Edit Changes
                        </Button>
                    )}
                </FormActions>
            )}
        >
            <Row>
                <TextBlock
                    label="Release"
                    value={(
                        <ReleaseName
                            title={release.name}
                            isLive={release.isLive}
                        />
                    )}
                />
                <TextBlock
                    label="Version"
                    value={release.version}
                />
                <TextBlock
                    label="Status"
                    value={release.statusDisplay}
                />
            </Row>
            <div>
                <div className={styles.label}>
                    Revision Note
                </div>
                <div className={styles.note}>
                    {savedNote || '-'}
                </div>
            </div>
            <NonFieldError>
                {error?.message}
            </NonFieldError>
            <div className={styles.tableSection}>
                {loading && <Loading absolute />}
                {!loading && savedRows && (
                    <ChangesTable rows={savedRows} />
                )}
            </div>
        </Modal>
    );
}

export default ReleaseChangesModal;
