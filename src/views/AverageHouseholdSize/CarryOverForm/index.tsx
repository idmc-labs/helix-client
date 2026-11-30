import React, { useCallback, useContext } from 'react';
import { Button } from '@togglecorp/toggle-ui';
import {
    gql,
    useMutation,
} from '@apollo/client';

import FormActions from '#components/FormActions';
import NotificationContext from '#components/NotificationContext';
import Loading from '#components/Loading';
import {
    CarryOverHouseholdSizeMutation,
    CarryOverHouseholdSizeMutationVariables,
} from '#generated/types';

import styles from './styles.module.css';

const CARRY_OVER_HOUSEHOLD_SIZE = gql`
    mutation CarryOverHouseholdSize($targetYear: Int!) {
        carryOverHouseholdSize(targetYear: $targetYear) {
            errors
            ok
            result {
                id
            }
        }
    }
`;

interface CarryOverFormProps {
    onFormCancel: () => void;
    onFormSave: () => void;
}

function CarryOverForm(props: CarryOverFormProps) {
    const {
        onFormCancel,
        onFormSave,
    } = props;

    const {
        notify,
        notifyGQLError,
    } = useContext(NotificationContext);

    // NOTE: carry over is always from current year to next year
    const sourceYear = new Date().getFullYear();
    const targetYear = sourceYear + 1;

    const [
        carryOverHouseholdSize,
        { loading },
    ] = useMutation<CarryOverHouseholdSizeMutation, CarryOverHouseholdSizeMutationVariables>(
        CARRY_OVER_HOUSEHOLD_SIZE,
        {
            onCompleted: (response) => {
                const { carryOverHouseholdSize: carryOverResponse } = response;
                if (!carryOverResponse) {
                    return;
                }
                const { errors, ok, result } = carryOverResponse;
                if (errors) {
                    notifyGQLError(errors);
                }
                if (ok) {
                    notify({
                        children: `${result?.length ?? 0} AHHS values carried over successfully!`,
                        variant: 'success',
                    });
                    onFormSave();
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

    const handleConfirm = useCallback(
        () => {
            carryOverHouseholdSize({
                variables: { targetYear },
            });
        },
        [carryOverHouseholdSize, targetYear],
    );

    return (
        <div className={styles.form}>
            {loading && <Loading absolute />}
            <p>
                {`Are you sure you want to carry over AHHS values from ${sourceYear} to ${targetYear}? This can only be done once.`}
            </p>
            <FormActions>
                <Button
                    name={undefined}
                    onClick={onFormCancel}
                    disabled={loading}
                >
                    Cancel
                </Button>
                <Button
                    name={undefined}
                    onClick={handleConfirm}
                    disabled={loading}
                    variant="primary"
                >
                    Confirm
                </Button>
            </FormActions>
        </div>
    );
}

export default CarryOverForm;
