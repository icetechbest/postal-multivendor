'use client';
// Core
import { Form, Formik } from 'formik';
import { useMutation } from '@apollo/client';

// Components
import ConfigCard from '../../view/card';

// Hooks
import useToast from '@/lib/hooks/useToast';
import { useConfiguration } from '@/lib/hooks/useConfiguration';

// GraphQL
import {
  GET_CONFIGURATION,
  SAVE_PAYMENT_TRANSFER_CONFIGURATION,
} from '@/lib/api/graphql';

const inputClass =
  'h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm focus:outline-none dark:border-dark-600 dark:bg-transparent';

interface ITransferFormValues {
  enabled: boolean;
  account: string;
  accountName: string;
}

interface ITransferCardProps {
  title: string;
  accountLabel: string;
  accountHint: string;
  initialValues: ITransferFormValues;
  /** Maps the form to the fields the backend expects. */
  toInput: (values: ITransferFormValues) => Record<string, unknown>;
}

const TransferCard = ({
  title,
  accountLabel,
  accountHint,
  initialValues,
  toInput,
}: ITransferCardProps) => {
  const { showToast } = useToast();
  const [mutate, { loading }] = useMutation(
    SAVE_PAYMENT_TRANSFER_CONFIGURATION,
    { refetchQueries: [{ query: GET_CONFIGURATION }] }
  );

  const handleSubmit = (values: ITransferFormValues) => {
    // The customer app only shows the option when the account is filled in, so require it when enabling.
    if (values.enabled && !values.account.trim()) {
      showToast({
        type: 'error',
        title: 'Error!',
        message: `${accountLabel} is required to enable ${title}`,
        duration: 3000,
      });
      return;
    }
    mutate({
      variables: { configurationInput: toInput(values) },
      onCompleted: () =>
        showToast({
          type: 'success',
          title: 'Success!',
          message: `${title} Configurations Updated`,
          duration: 3000,
        }),
      onError: (error) =>
        showToast({
          type: 'error',
          title: 'Error!',
          message: error.graphQLErrors?.[0]?.message || 'ActionFailedTryAgain',
          duration: 3000,
        }),
    });
  };

  return (
    <Formik
      initialValues={initialValues}
      onSubmit={handleSubmit}
      enableReinitialize
    >
      {({ values, handleSubmit, setFieldValue }) => (
        <Form onSubmit={handleSubmit}>
          <ConfigCard
            cardTitle={title}
            buttonLoading={loading}
            toggleLabel={'Status'}
            toggleOnChange={() => setFieldValue('enabled', !values.enabled)}
            toggleValue={values.enabled}
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-y-1">
                <label className="text-sm font-[500]">{accountLabel}</label>
                <input
                  type="text"
                  className={inputClass}
                  value={values.account}
                  onChange={(e) => setFieldValue('account', e.target.value)}
                />
                <span className="text-xs text-gray-500">{accountHint}</span>
              </div>
              <div className="flex flex-col gap-y-1">
                <label className="text-sm font-[500]">Account holder name</label>
                <input
                  type="text"
                  className={inputClass}
                  value={values.accountName}
                  onChange={(e) => setFieldValue('accountName', e.target.value)}
                />
                <span className="text-xs text-gray-500">
                  Shown to the customer so they can check who they are paying.
                </span>
              </div>
            </div>
          </ConfigCard>
        </Form>
      )}
    </Formik>
  );
};

const PaymentTransferAddForm = () => {
  const {
    INSTAPAY_ENABLED,
    INSTAPAY_ADDRESS,
    INSTAPAY_ACCOUNT_NAME,
    VODAFONE_CASH_ENABLED,
    VODAFONE_CASH_NUMBER,
    VODAFONE_CASH_ACCOUNT_NAME,
  } = useConfiguration();

  return (
    <div className="space-y-6">
      <TransferCard
        title="InstaPay"
        accountLabel="InstaPay address (IPA)"
        accountHint="Example: name@instapay. Customers send the money here, then attach a screenshot."
        initialValues={{
          enabled: INSTAPAY_ENABLED,
          account: INSTAPAY_ADDRESS,
          accountName: INSTAPAY_ACCOUNT_NAME,
        }}
        toInput={(v) => ({
          instapayEnabled: v.enabled,
          instapayAddress: v.account.trim(),
          instapayAccountName: v.accountName.trim(),
        })}
      />
      <TransferCard
        title="Vodafone Cash"
        accountLabel="Vodafone Cash number"
        accountHint="Example: 01XXXXXXXXX. Customers send the money here, then attach a screenshot."
        initialValues={{
          enabled: VODAFONE_CASH_ENABLED,
          account: VODAFONE_CASH_NUMBER,
          accountName: VODAFONE_CASH_ACCOUNT_NAME,
        }}
        toInput={(v) => ({
          vodafoneCashEnabled: v.enabled,
          vodafoneCashNumber: v.account.trim(),
          vodafoneCashAccountName: v.accountName.trim(),
        })}
      />
    </div>
  );
};

export default PaymentTransferAddForm;
