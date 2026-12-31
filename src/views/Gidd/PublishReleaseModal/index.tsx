import React, { useCallback, useContext, useState } from 'react';
import { gql, useMutation } from '@apollo/client';
import { Button, Modal } from '@togglecorp/toggle-ui';

import { formatDate } from '#components/DateTime';
import FormActions from '#components/FormActions';
import Loading from '#components/Loading';
import NonFieldError from '#components/NonFieldError';
import NotificationContext from '#components/NotificationContext';
import Row from '#components/Row';
import TextBlock from '#components/TextBlock';
import {
    GiddLiveReleaseQuery,
    GiddReleaseListQuery,
    UpdateDataMutation,
    UpdateDataMutationVariables,
} from '#generated/types';

import styles from './styles.module.css';

const UPDATE_DATA = gql`
    mutation UpdateData($releaseId: ID!) {
        giddUpdateData(releaseId: $releaseId) {
            ok
            errors
            result {
                id
                status
                completedAt
                statusDisplay
                triggeredAt
                triggeredBy {
                    id
                    fullName
                }
            }
        }
    }
`;

type Release = NonNullable<NonNullable<GiddReleaseListQuery['giddReleases']>['results']>[number];

interface Props {
    release: Pick<Release, 'id' | 'name' | 'version' | 'releaseDate'>;
    liveRelease: GiddLiveReleaseQuery['giddLiveRelease'];
    publishDisabled: boolean;
    onClose: () => void;
}

function PublishReleaseModal(props: Props) {
    const {
        release,
        liveRelease,
        publishDisabled,
        onClose,
    } = props;

    const { notify } = useContext(NotificationContext);
    const [errorMessage, setErrorMessage] = useState<string>();

    const [
        updateData,
        { loading: publishPending },
    ] = useMutation<UpdateDataMutation, UpdateDataMutationVariables>(
        UPDATE_DATA,
        {
            refetchQueries: ['PendingGiddLogs', 'GiddReleaseRuns'],
            awaitRefetchQueries: true,
            onCompleted: (response) => {
                const { giddUpdateData: updateDataResponse } = response;
                if (!updateDataResponse) {
                    return;
                }
                const { errors, result } = updateDataResponse;
                if (errors && errors.length > 0) {
                    setErrorMessage(errors[0].messages);
                    return;
                }
                if (result) {
                    notify({
                        children: 'GIDD update started successfully!',
                        variant: 'success',
                    });
                    onClose();
                }
            },
            onError: (error) => {
                setErrorMessage(error.message);
            },
        },
    );

    const handlePublish = useCallback(
        () => {
            setErrorMessage(undefined);
            updateData({ variables: { releaseId: release.id } });
        },
        [updateData, release.id],
    );

    const handleClose = useCallback(
        () => {
            if (!publishPending) {
                onClose();
            }
        },
        [publishPending, onClose],
    );

    const otherLiveRelease = liveRelease && liveRelease.id !== release.id
        ? liveRelease
        : undefined;

    return (
        <Modal
            heading="Publish release"
            onClose={handleClose}
            closeButtonHidden={publishPending}
            size="small"
            freeHeight
            footer={(
                <FormActions>
                    <Button
                        name={undefined}
                        onClick={handleClose}
                        disabled={publishPending}
                    >
                        Cancel
                    </Button>
                    <Button
                        name={undefined}
                        variant="primary"
                        onClick={handlePublish}
                        disabled={publishPending || publishDisabled}
                    >
                        Publish release
                    </Button>
                </FormActions>
            )}
        >
            <div className={styles.content}>
                {publishPending && <Loading absolute />}
                <NonFieldError>
                    {errorMessage}
                </NonFieldError>
                <Row>
                    <TextBlock
                        label="Release"
                        value={release.name}
                    />
                    <TextBlock
                        label="Version"
                        value={release.version}
                    />
                    <TextBlock
                        label="Release date"
                        value={formatDate(release.releaseDate)}
                    />
                </Row>
                <div>
                    When the run succeeds, this data replaces the public GIDD data
                    and this release becomes live. You can republish it for one week
                    after its first successful run.
                    {otherLiveRelease && ` Until then, ${otherLiveRelease.name} (${otherLiveRelease.version}) stays live.`}
                </div>
            </div>
        </Modal>
    );
}

export default PublishReleaseModal;
