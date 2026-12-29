import React, { useCallback, useContext } from 'react';
import {
    gql,
    useMutation,
} from '@apollo/client';
import { isDefined } from '@togglecorp/fujs';
import {
    Button,
    Modal,
} from '@togglecorp/toggle-ui';

import FormActions from '#components/FormActions';
import NonFieldError from '#components/NonFieldError';
import NotificationContext from '#components/NotificationContext';
import {
    CarryOverHouseholdSizeMutation,
    CarryOverHouseholdSizeMutationVariables,
} from '#generated/types';

const CARRY_OVER_HOUSEHOLD_SIZE = gql`
    mutation CarryOverHouseholdSize {
        carryOverHouseholdSize {
            errors
            ok
            sourceYear
            targetYear
            totalCount
        }
    }
`;

interface CarryOverModalProps {
    onClose: () => void;
    onCarryOver: () => void;
    sourceYear: number | undefined;
    latestYearError: boolean;
}

function CarryOverModal(props: CarryOverModalProps) {
    const {
        onClose,
        onCarryOver,
        sourceYear,
        latestYearError,
    } = props;

    const {
        notify,
        notifyGQLError,
    } = useContext(NotificationContext);

    const targetYear = isDefined(sourceYear) ? sourceYear + 1 : undefined;
    const currentYear = new Date().getFullYear();
    const targetYearTooLate = isDefined(targetYear) && targetYear > currentYear + 1;
    const carryOverAllowed = isDefined(targetYear) && !targetYearTooLate;

    let carryOverMessage: string | undefined;
    if (latestYearError) {
        carryOverMessage = undefined;
    } else if (!isDefined(targetYear)) {
        carryOverMessage = 'There are no active AHHS values to carry over.';
    } else if (targetYearTooLate) {
        carryOverMessage = `The ${sourceYear} AHHS values cannot be carried over into ${targetYear}, as it is more than one year after ${currentYear}.`;
    } else {
        carryOverMessage = `Copy the ${sourceYear} AHHS values into ${targetYear}?`;
    }

    const [
        carryOverHouseholdSize,
        { loading: carryOverPending },
    ] = useMutation<CarryOverHouseholdSizeMutation, CarryOverHouseholdSizeMutationVariables>(
        CARRY_OVER_HOUSEHOLD_SIZE,
        {
            onCompleted: (response) => {
                const { carryOverHouseholdSize: carryOverResponse } = response;
                if (!carryOverResponse) {
                    return;
                }
                const {
                    errors,
                    ok,
                    targetYear: carriedTargetYear,
                    totalCount,
                } = carryOverResponse;
                if (errors) {
                    notifyGQLError(errors);
                    return;
                }
                if (ok) {
                    notify({
                        children: `${totalCount} AHHS values carried over into ${carriedTargetYear}`,
                        variant: 'success',
                    });
                    onCarryOver();
                }
            },
            onError: (errors) => {
                notify({
                    children: errors.message,
                    variant: 'error',
                });
            },
        },
    );

    const handleCarryOver = useCallback(
        () => {
            carryOverHouseholdSize();
        },
        [carryOverHouseholdSize],
    );

    return (
        <Modal
            heading="Carry Over AHHS"
            onClose={onClose}
            size="small"
            freeHeight
            footer={(
                <FormActions>
                    <Button
                        name={undefined}
                        onClick={onClose}
                        disabled={carryOverPending}
                    >
                        Cancel
                    </Button>
                    <Button
                        name={undefined}
                        variant="primary"
                        onClick={handleCarryOver}
                        disabled={carryOverPending || !carryOverAllowed}
                    >
                        Carry Over
                    </Button>
                </FormActions>
            )}
        >
            {latestYearError && (
                <NonFieldError>
                    Could not load the AHHS values to carry over. Reload the page and try again.
                </NonFieldError>
            )}
            {carryOverMessage}
        </Modal>
    );
}

export default CarryOverModal;
