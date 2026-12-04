import { useState, type ReactNode } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ArrowRight, ChevronLeft } from 'lucide-react';

import { paths } from '../../../routes/paths';
import {
  useCancelCustomerOrderRequestMutation,
  useGetCustomerOrderRequestQuery,
  type CustomerOrderRequest,
} from '../../../services/customerOrderRequestsApi';
import {
  getApiErrorMessage,
  getApiErrorStatus,
  isTransportError,
  type UnknownApiError,
} from '../../../services/apiError';
import { formatDate, formatDateTime, formatMoney } from '../../../lib/format';

import { CustomerHero } from '../../../components/customer/CustomerHero';
import { CustomerPageHeader } from '../../../components/customer/CustomerPageHeader';
import { DetailPanel } from '../../../components/customer/DetailPanel';
import { CUSTOMER_PRIMARY_BUTTON, CUSTOMER_SECONDARY_BUTTON } from '../../../components/customer/customerButtons';
import {
  CUSTOMER_PICKUP_LABEL,
  CUSTOMER_REQUEST_STATUS,
  canCancelRequest,
} from '../../../components/customer/customerRequestPresentation';
import { RequestStatusPill } from '../../../components/customer/RequestStatusPill';
import { ConfirmationModal } from '../../../components/feedback/ConfirmationModal';
import { LoadingState } from '../../../components/feedback/LoadingState';
import { ErrorState } from '../../../components/feedback/ErrorState';

const PANEL = 'rounded-2xl border border-sd-line bg-card shadow-sd-card';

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
 * /customer/requests/:id — one of the customer's order requests (OR.6,
 * page_structure §51.5). Shows everything the customer entered, the status,
 * the reason when not accepted, Cancel while waiting for review (no edit), and
 * the link to the order once it exists. Never shows who reviewed it.
 */
export default function CustomerRequestDetailPage() {
  const { id = '' } = useParams();
  const location = useLocation();
  const justSubmitted = (location.state as { justSubmitted?: boolean } | null)?.justSubmitted === true;
  const query = useGetCustomerOrderRequestQuery(id, { skip: !id });
  const [cancel, cancelState] = useCancelCustomerOrderRequestMutation();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  if (query.isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <CustomerHero>
          <BackLink />
        </CustomerHero>
        <div className={PANEL}>
          <LoadingState className="py-16" label="Loading request…" />
        </div>
      </div>
    );
  }
  if (query.isError || !query.data) {
    const notFound = getApiErrorStatus(query.error as UnknownApiError) === 404;
    return (
      <div className="flex flex-col gap-6">
        <CustomerHero>
          <BackLink />
        </CustomerHero>
        <div className={PANEL}>
          <ErrorState
            className="py-16"
            title={notFound ? 'Request not available' : 'Something went wrong'}
            message={notFound ? 'This request is not available.' : getApiErrorMessage(query.error as UnknownApiError)}
            onRetry={notFound ? undefined : () => void query.refetch()}
          />
        </div>
      </div>
    );
  }

  const request = query.data;
  const status = CUSTOMER_REQUEST_STATUS[request.status];

  const doCancel = async () => {
    setCancelError(null);
    try {
      await cancel(request.id).unwrap();
      setConfirmOpen(false);
    } catch (e) {
      const err = e as UnknownApiError;
      setConfirmOpen(false);
      setCancelError(
        isTransportError(err)
          ? 'We could not reach the server. Please try again.'
          : getApiErrorStatus(err) === 409
            ? 'This request was already handled, so it can no longer be cancelled.'
            : getApiErrorMessage(err),
      );
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <CustomerHero>
        <BackLink />
        <CustomerPageHeader
          tone="dark"
          eyebrow={`Request ${request.requestNumber}`}
          title={status.label}
          lead={status.description}
          action={<RequestStatusPill status={request.status} tone="dark" />}
        />
      </CustomerHero>

      {justSubmitted && request.status === 'PENDING' && (
        <p role="status" className="rounded-[10px] border border-success-200 bg-success-50 px-4 py-3 text-sm text-success-700">
          Request sent. We will review it soon.
        </p>
      )}
      {cancelError && (
        <p role="alert" className="rounded-[10px] border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700">
          {cancelError}
        </p>
      )}

      <div className="sd-stagger flex flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[3_1_480px] flex-col gap-5">
          <Outcome request={request} />

          <DetailPanel title="Who receives it" titleStyle="title">
            <dl className="divide-y divide-sd-line-subtle">
              <Row label="Receiver">{request.receiver.name}</Row>
              <Row label="Phone">
                {request.receiver.phone}
                {request.receiver.altPhone ? ` · ${request.receiver.altPhone}` : ''}
              </Row>
              <Row label="Area">{request.receiver.area.name}</Row>
              <Row label="Address">
                {request.receiver.address}
                {request.receiver.buildingFloor ? `, ${request.receiver.buildingFloor}` : ''}
              </Row>
              {request.receiver.mapLink && <Row label="Location link">{request.receiver.mapLink}</Row>}
              {request.receiver.instructions && <Row label="Instructions">{request.receiver.instructions}</Row>}
            </dl>
          </DetailPanel>
        </div>

        <div className="flex min-w-0 flex-[2_1_320px] flex-col gap-5">
          <DetailPanel title="The parcel" titleStyle="title">
            <dl className="divide-y divide-sd-line-subtle">
              <Row label="Contents">{request.package.description}</Row>
              <Row label="Packages">{request.package.packageCount}</Row>
              {request.package.packageNotes && <Row label="Notes">{request.package.packageNotes}</Row>}
              <Row label="Order amount">
                <span className="font-semibold tabular-nums">{formatMoney(request.orderAmount)}</span>
              </Row>
              <Row label="Pickup">{CUSTOMER_PICKUP_LABEL[request.parcelIntakePreference]}</Row>
              {request.customerNotes && <Row label="Your notes">{request.customerNotes}</Row>}
              <Row label="Sent">{formatDateTime(request.submittedAt)}</Row>
            </dl>
          </DetailPanel>

          {canCancelRequest(request.status) && (
            <div className={`${PANEL} flex flex-col gap-3 p-5`}>
              <p className="text-sm text-sd-text-2">
                Need to change something? Cancel this request and send a new one.
              </p>
              <button
                type="button"
                className={CUSTOMER_SECONDARY_BUTTON}
                onClick={() => setConfirmOpen(true)}
                disabled={cancelState.isLoading}
              >
                Cancel request
              </button>
            </div>
          )}
        </div>
      </div>

      <ConfirmationModal
        open={confirmOpen}
        title="Cancel this request?"
        description="We will not create an order from it. You can send a new request at any time."
        confirmLabel="Cancel request"
        confirmVariant="danger"
        cancelLabel="Keep it"
        confirmLoading={cancelState.isLoading}
        onConfirm={() => void doCancel()}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-3 py-2 text-sm">
      <dt className="text-sd-text-2">{label}</dt>
      <dd className="break-words text-sd-ink">{children}</dd>
    </div>
  );
}

function Outcome({ request }: { request: CustomerOrderRequest }) {
  if (request.status === 'CONVERTED' && request.convertedOrder) {
    return (
      <div className={`${PANEL} flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between`}>
        <div className="text-sm">
          <p className="font-semibold text-sd-ink">Order {request.convertedOrder.orderNumber}</p>
          <p className="text-sd-text-2">
            Tracking {request.convertedOrder.trackingCode}
            {request.reviewedAt ? ` · created ${formatDate(request.reviewedAt)}` : ''}
          </p>
        </div>
        <Link to={paths.customer.orderDetail(request.convertedOrder.id)} className={CUSTOMER_PRIMARY_BUTTON}>
          View order
          <ArrowRight aria-hidden="true" />
        </Link>
      </div>
    );
  }
  if (request.status === 'REJECTED') {
    return (
      <div className={`${PANEL} p-5 text-sm`}>
        <p className="font-semibold text-sd-ink">Why it was not accepted</p>
        <p className="mt-1 text-sd-text-2">{request.rejectionReason}</p>
        <Link to={paths.customer.requestNew} className={`${CUSTOMER_SECONDARY_BUTTON} mt-4`}>
          Send a new request
        </Link>
      </div>
    );
  }
  if (request.status === 'CANCELLED' && request.cancelledAt) {
    return (
      <div className={`${PANEL} p-5 text-sm text-sd-text-2`}>Cancelled on {formatDateTime(request.cancelledAt)}.</div>
    );
  }
  return null;
}
