import { useId, useMemo, useState } from 'react';
import { useForm, type UseFormSetError } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronLeft, Send } from 'lucide-react';

import { paths } from '../../../routes/paths';
import {
  useCreateCustomerOrderRequestMutation,
  useGetCustomerOrderRequestOptionsQuery,
} from '../../../services/customerOrderRequestsApi';
import {
  getApiErrorMessage,
  getApiErrorStatus,
  getApiValidationDetails,
  isTransportError,
  type UnknownApiError,
} from '../../../services/apiError';
import { phoneInput } from '../../../lib/phoneFormat';

import { CustomerHero } from '../../../components/customer/CustomerHero';
import { CustomerPageHeader } from '../../../components/customer/CustomerPageHeader';
import { DetailPanel } from '../../../components/customer/DetailPanel';
import { CUSTOMER_PRIMARY_BUTTON, CUSTOMER_SECONDARY_BUTTON } from '../../../components/customer/customerButtons';
import { CUSTOMER_PICKUP_LABEL } from '../../../components/customer/customerRequestPresentation';
import { TextField, TextAreaField, SelectField } from '../../../components/forms/Field';
import { LoadingState } from '../../../components/feedback/LoadingState';
import { ErrorState } from '../../../components/feedback/ErrorState';
import { EmptyState } from '../../../components/feedback/EmptyState';

import {
  CUSTOMER_REQUEST_DEFAULTS,
  CUSTOMER_REQUEST_FIELDS,
  customerRequestSchema,
  toCreateCustomerOrderRequest,
  type CustomerRequestFormValues,
} from './customerRequestForm.schema';

const PANEL = 'rounded-2xl border border-sd-line bg-card shadow-sd-card';

const PICKUP_OPTIONS = [
  { value: 'ALREADY_AT_COMPANY', hint: 'You drop the parcel off at our office.' },
  { value: 'DRIVER_COLLECTION', hint: 'A driver picks the parcel up from you.' },
] as const;

function applyServerFieldErrors(error: UnknownApiError, setError: UseFormSetError<CustomerRequestFormValues>): boolean {
  const details = getApiValidationDetails(error);
  const props =
    details && typeof details === 'object'
      ? (details as { properties?: Record<string, { errors?: unknown }> }).properties
      : undefined;
  if (!props) return false;
  let mapped = false;
  for (const [key, node] of Object.entries(props)) {
    if (!CUSTOMER_REQUEST_FIELDS.has(key)) continue;
    const message = Array.isArray(node?.errors) ? node.errors[0] : undefined;
    if (typeof message === 'string' && message) {
      setError(key as keyof CustomerRequestFormValues, { type: 'server', message });
      mapped = true;
    }
  }
  return mapped;
}

function BackLink() {
  return (
    <Link
      to={paths.customer.orders}
      className="sd-press inline-flex items-center gap-1 self-start text-sm font-semibold text-sd-on-dark hover:text-white"
    >
      <ChevronLeft className="size-4" aria-hidden="true" />
      My orders
    </Link>
  );
}

/**
 * /customer/requests/new — submit an order request (OR.6, page_structure §51.4).
 *
 * Only the receiver, the parcel, the order amount, the pickup preference and
 * notes. The company completes everything else and creates the order. Shown
 * only when the customer's access is on (otherwise an explanation); the server
 * enforces the same rule (403) on submit.
 */
export default function CustomerNewRequestPage() {
  const navigate = useNavigate();
  const formErrorId = useId();
  const options = useGetCustomerOrderRequestOptionsQuery();
  const [createRequest] = useCreateCustomerOrderRequestMutation();
  const [formError, setFormError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CustomerRequestFormValues>({
    resolver: zodResolver(customerRequestSchema),
    mode: 'onTouched',
    defaultValues: CUSTOMER_REQUEST_DEFAULTS,
  });

  const areaOptions = useMemo(
    () => (options.data?.areas ?? []).map((a) => ({ value: a.id, label: a.name })),
    [options.data],
  );

  const busy = isSubmitting || submitted;

  const onSubmit = handleSubmit(async (values) => {
    if (submitted) return;
    setFormError(null);
    try {
      const created = await createRequest(toCreateCustomerOrderRequest(values)).unwrap();
      setSubmitted(true);
      navigate(paths.customer.requestDetail(created.id), { state: { justSubmitted: true } });
    } catch (e) {
      const err = e as UnknownApiError;
      if (isTransportError(err)) {
        setFormError('We could not confirm whether your request was sent. Check My Orders before sending it again.');
        return;
      }
      const status = getApiErrorStatus(err);
      if (status === 403) {
        setFormError('Order requests are not available for your account right now.');
        void options.refetch();
        return;
      }
      if (applyServerFieldErrors(err, setError)) {
        setFormError('Please fix the highlighted fields and try again.');
        return;
      }
      setFormError(
        typeof status === 'number' && status >= 500
          ? 'Something went wrong. Please try again.'
          : getApiErrorMessage(err),
      );
    }
  });

  const hero = (
    <CustomerHero>
      <BackLink />
      <CustomerPageHeader
        tone="dark"
        eyebrow="New request"
        title="Send us"
        highlight="a new order."
        lead="Tell us where the parcel goes and what it is. We complete the rest and create the order — you will see it in My Orders."
      />
    </CustomerHero>
  );

  if (options.isLoading) {
    return (
      <div className="flex flex-col gap-6">
        {hero}
        <div className={PANEL}>
          <LoadingState className="py-16" label="Loading…" />
        </div>
      </div>
    );
  }
  if (options.isError) {
    return (
      <div className="flex flex-col gap-6">
        {hero}
        <div className={PANEL}>
          <ErrorState
            className="py-16"
            message={getApiErrorMessage(options.error as UnknownApiError)}
            onRetry={() => void options.refetch()}
          />
        </div>
      </div>
    );
  }
  if (!options.data?.enabled) {
    return (
      <div className="flex flex-col gap-6">
        {hero}
        <div className={PANEL}>
          <EmptyState
            className="py-16"
            title="Order requests are not available"
            description="Order requests are not turned on for your account. Please contact us to send a new order."
            action={
              <Link to={paths.customer.orders} className={CUSTOMER_SECONDARY_BUTTON}>
                Back to My Orders
              </Link>
            }
          />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {hero}

      {formError && (
        <div
          id={formErrorId}
          role="alert"
          className="rounded-[10px] border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700"
        >
          {formError}
        </div>
      )}

      <form noValidate onSubmit={(e) => void onSubmit(e)} className="flex flex-col gap-5">
        <fieldset disabled={busy} className="flex flex-col gap-5 disabled:opacity-80">
          <DetailPanel title="Who receives it" titleStyle="title">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="Receiver name"
                required
                autoComplete="off"
                error={errors.receiverName?.message}
                {...register('receiverName')}
              />
              <TextField
                label="Phone"
                required
                inputMode="tel"
                autoComplete="off"
                error={errors.receiverPhone?.message}
                {...phoneInput(register('receiverPhone'))}
              />
              <TextField
                label="Other phone"
                inputMode="tel"
                autoComplete="off"
                error={errors.receiverAltPhone?.message}
                {...phoneInput(register('receiverAltPhone'))}
              />
              <SelectField
                label="Area"
                required
                placeholder="Select an area…"
                options={areaOptions}
                error={errors.receiverAreaId?.message}
                {...register('receiverAreaId')}
              />
            </div>
            <div className="mt-4 grid gap-4">
              <TextAreaField
                label="Address"
                required
                rows={2}
                error={errors.receiverAddress?.message}
                {...register('receiverAddress')}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField
                  label="Building / floor"
                  autoComplete="off"
                  error={errors.receiverBuildingFloor?.message}
                  {...register('receiverBuildingFloor')}
                />
                <TextField
                  label="Location link"
                  autoComplete="off"
                  error={errors.receiverMapLink?.message}
                  {...register('receiverMapLink')}
                />
              </div>
              <TextAreaField
                label="Delivery instructions"
                rows={2}
                error={errors.receiverInstructions?.message}
                {...register('receiverInstructions')}
              />
            </div>
          </DetailPanel>

          <DetailPanel title="The parcel" titleStyle="title">
            <div className="grid gap-4">
              <TextAreaField
                label="What is in the parcel"
                required
                rows={2}
                error={errors.description?.message}
                {...register('description')}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField
                  label="Number of packages"
                  inputMode="numeric"
                  error={errors.packageCount?.message}
                  {...register('packageCount')}
                />
                <TextField
                  label="Order amount"
                  required
                  inputMode="decimal"
                  placeholder="0.00"
                  hint="The value of the goods. The delivery fee is set by us."
                  error={errors.orderAmount?.message}
                  {...register('orderAmount')}
                />
              </div>
              <TextAreaField
                label="Package notes"
                rows={2}
                error={errors.packageNotes?.message}
                {...register('packageNotes')}
              />
            </div>
          </DetailPanel>

          <DetailPanel title="Getting the parcel to us" titleStyle="title">
            <fieldset>
              <legend className="sr-only">How the parcel reaches us</legend>
              <div className="grid gap-3 sm:grid-cols-2" role="radiogroup">
                {PICKUP_OPTIONS.map((o) => (
                  <label
                    key={o.value}
                    className="flex cursor-pointer gap-3 rounded-[12px] border border-sd-line bg-card p-4 text-sm has-[:checked]:border-sd-red has-[:checked]:bg-sd-red-50 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-sd-red"
                  >
                    <input
                      type="radio"
                      value={o.value}
                      className="mt-0.5 size-4 shrink-0 accent-[var(--color-sd-red)]"
                      {...register('parcelIntakePreference')}
                    />
                    <span>
                      <span className="block font-semibold text-sd-ink">{CUSTOMER_PICKUP_LABEL[o.value]}</span>
                      <span className="block text-xs text-sd-text-2">{o.hint}</span>
                    </span>
                  </label>
                ))}
              </div>
              {errors.parcelIntakePreference?.message && (
                <p className="mt-1 text-xs text-danger-700">{errors.parcelIntakePreference.message}</p>
              )}
            </fieldset>
            <div className="mt-4">
              <TextAreaField
                label="Notes for us"
                rows={2}
                error={errors.customerNotes?.message}
                {...register('customerNotes')}
              />
            </div>
          </DetailPanel>
        </fieldset>

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Link to={paths.customer.orders} className={CUSTOMER_SECONDARY_BUTTON}>
            Cancel
          </Link>
          <button type="submit" disabled={busy} className={CUSTOMER_PRIMARY_BUTTON}>
            <Send aria-hidden="true" />
            {isSubmitting ? 'Sending…' : 'Send request'}
          </button>
        </div>
      </form>
    </div>
  );
}
