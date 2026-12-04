import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

import { paths } from '../../../routes/paths';
import {
  useConvertOrderRequestMutation,
  useGetOrderRequestQuery,
  useRejectOrderRequestMutation,
} from '../../../services/orderRequestsApi';
import type { ManagementOrderRequest } from '../../../services/domain.types';
import {
  getApiErrorMessage,
  getApiErrorStatus,
  isTransportError,
  type UnknownApiError,
} from '../../../services/apiError';
import { formatDateTime, formatMoney } from '../../../lib/format';

import { PageHeader } from '../../../components/data-display/PageHeader';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { TextAreaField } from '../../../components/forms/Field';
import { ConfirmationModal } from '../../../components/feedback/ConfirmationModal';
import { LoadingState } from '../../../components/feedback/LoadingState';
import { ErrorState } from '../../../components/feedback/ErrorState';
import { EmptyState } from '../../../components/feedback/EmptyState';

import { CreateOrderForm } from '../orders/create/CreateOrderForm';
import {
  ORDER_REQUEST_STATUS_LABEL,
  ORDER_REQUEST_STATUS_TONE,
  PICKUP_PREFERENCE_LABEL,
  requestToCreateOrderFormValues,
} from './orderRequestPresentation';

const REJECT_REASON_MAX = 1000;

/**
 * Review one customer order request (page_structure.md §51.2). orders.create.
 *
 * PENDING: the customer's original request (read-only) beside the Create Order
 * form, prefilled from the request with the customer locked. Converting sends
 * the full Create Order body to POST /order-requests/:id/convert — the backend
 * creates the order through createOrder and marks the request CONVERTED in the
 * same transaction. Reject needs a reason, which the customer sees.
 *
 * Final states are read-only. A 409 (someone else handled it first) refreshes
 * the request through cache invalidation and the page shows its final state.
 */
export default function OrderRequestReviewPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const query = useGetOrderRequestQuery(id, { skip: !id });
  const [convert] = useConvertOrderRequestMutation();
  const [reject, rejectState] = useRejectOrderRequestMutation();

  const [rejectOpen, setRejectOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [rejectError, setRejectError] = useState<string | null>(null);

  const backToQueue = () => navigate(paths.management.orderRequests);

  const backLink = (onClick: () => void = backToQueue) => (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1 text-sm text-ink-muted hover:text-ink"
    >
      <ArrowLeft className="size-4" aria-hidden="true" />
      Back to order requests
    </button>
  );

  if (query.isLoading) {
    return (
      <div className="space-y-4">
        {backLink()}
        <Card flush>
          <LoadingState className="py-16" />
        </Card>
      </div>
    );
  }
  if (query.isError || !query.data) {
    const notFound = getApiErrorStatus(query.error as UnknownApiError) === 404;
    return (
      <div className="space-y-4">
        {backLink()}
        <Card flush>
          {notFound ? (
            <EmptyState className="py-16" title="Request not found" description="It may have been removed, or the link is wrong." />
          ) : (
            <ErrorState
              className="py-16"
              message={getApiErrorMessage(query.error as UnknownApiError)}
              onRetry={() => void query.refetch()}
            />
          )}
        </Card>
      </div>
    );
  }

  const request = query.data;
  const pending = request.status === 'PENDING';

  const header = (onBack?: () => void) => (
    <>
      {backLink(onBack)}
      <PageHeader
        size="lg"
        title={`Order request ${request.requestNumber}`}
        description={
          pending
            ? 'Complete the order details and convert the request, or reject it. The customer’s original request is shown for reference and is never changed.'
            : 'This request has been handled. It is kept as submitted for reference.'
        }
        actions={
          <Badge tone={ORDER_REQUEST_STATUS_TONE[request.status]} dot>
            {ORDER_REQUEST_STATUS_LABEL[request.status]}
          </Badge>
        }
      />
    </>
  );

  const submitReject = async () => {
    const trimmed = reason.trim();
    if (!trimmed) {
      setRejectError('Enter the reason the customer will see.');
      return;
    }
    setRejectError(null);
    try {
      await reject({ id: request.id, reason: trimmed }).unwrap();
      setRejectOpen(false);
      setReason('');
    } catch (e) {
      const err = e as UnknownApiError;
      setRejectError(
        isTransportError(err) ? 'Unable to reach the server. Please try again.' : getApiErrorMessage(err),
      );
    }
  };

  if (!pending) {
    return (
      <div className="mx-auto max-w-3xl space-y-5 pb-4">
        {header()}
        <OutcomeCard request={request} />
        <RequestSummary request={request} />
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-4">
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-5 lg:order-2 lg:sticky lg:top-4">
          {!request.customer.isActive && (
            <p role="alert" className="rounded-control border border-danger-200 bg-danger-50 px-3 py-2 text-sm text-danger-700">
              This customer is inactive, so the request cannot be converted. Reject it or reactivate the customer first.
            </p>
          )}
          <RequestSummary request={request} />
        </div>
        <div className="min-w-0 lg:order-1">
          <CreateOrderForm
            className="space-y-5"
            defaultValues={requestToCreateOrderFormValues(request)}
            lockCustomer
            submitOrder={(body) => convert({ id: request.id, body }).unwrap().then((r) => r.order)}
            onCreated={(order, assigned) =>
              navigate(paths.management.orderDetail(order.id), {
                state: {
                  justCreated: true,
                  assigned,
                  orderNumber: order.orderNumber,
                  trackingCode: order.trackingCode,
                },
              })
            }
            onLeave={backToQueue}
            header={(attemptLeave) => header(attemptLeave)}
            primaryLabel={(label) =>
              label === 'Create order' ? 'Convert to order' : label.replace(/^Create &/, 'Convert &')
            }
            extraActions={
              <Button type="button" variant="danger" onClick={() => setRejectOpen(true)}>
                Reject request
              </Button>
            }
            transportErrorMessage="We could not confirm whether the request was converted. Reload this request before trying again."
          />
        </div>
      </div>

      <ConfirmationModal
        open={rejectOpen}
        title={`Reject ${request.requestNumber}?`}
        description={
          <div className="space-y-3">
            <p>The customer will see this reason. The request cannot be converted afterwards.</p>
            <TextAreaField
              label="Reason"
              required
              rows={3}
              maxLength={REJECT_REASON_MAX}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              error={rejectError ?? undefined}
            />
          </div>
        }
        confirmLabel="Reject request"
        confirmVariant="danger"
        confirmLoading={rejectState.isLoading}
        confirmDisabled={reason.trim() === ''}
        cancelLabel="Keep reviewing"
        onConfirm={() => void submitReject()}
        onCancel={() => {
          setRejectOpen(false);
          setRejectError(null);
        }}
      />
    </div>
  );
}

/* --------------------------------------------------------------- */

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[8rem_minmax(0,1fr)] gap-2 py-1.5 text-sm">
      <dt className="text-ink-muted">{label}</dt>
      <dd className="break-words text-ink">{children}</dd>
    </div>
  );
}

/** The customer's original submission, read-only. */
function RequestSummary({ request }: { request: ManagementOrderRequest }) {
  const r = request.receiver;
  return (
    <Card className="space-y-3">
      <div>
        <h2 className="text-base font-semibold text-ink">Customer’s request</h2>
        <p className="text-xs text-ink-muted">As submitted on {formatDateTime(request.submittedAt)}.</p>
      </div>
      <dl className="divide-y divide-line-subtle">
        <Row label="Customer">
          <Link to={paths.management.customerDetail(request.customer.id)} className="text-brand-700 hover:underline">
            {request.customer.customerNumber} · {request.customer.name}
          </Link>
        </Row>
        <Row label="Receiver">{r.name}</Row>
        <Row label="Phone">
          {r.phone}
          {r.altPhone ? ` · ${r.altPhone}` : ''}
        </Row>
        <Row label="Area">{r.area.name}</Row>
        <Row label="Address">
          {r.address}
          {r.buildingFloor ? `, ${r.buildingFloor}` : ''}
        </Row>
        {r.mapLink && <Row label="Map link">{r.mapLink}</Row>}
        {r.instructions && <Row label="Instructions">{r.instructions}</Row>}
        <Row label="Package">
          {request.package.description} · {request.package.packageCount}{' '}
          {request.package.packageCount === 1 ? 'package' : 'packages'}
        </Row>
        {request.package.packageNotes && <Row label="Package notes">{request.package.packageNotes}</Row>}
        <Row label="Order amount">
          <span className="font-medium tabular-nums">{formatMoney(request.orderAmount)}</span>
        </Row>
        <Row label="Pickup">{PICKUP_PREFERENCE_LABEL[request.parcelIntakePreference]}</Row>
        {request.customerNotes && <Row label="Notes">{request.customerNotes}</Row>}
      </dl>
    </Card>
  );
}

/** What happened to a request that is no longer pending. */
function OutcomeCard({ request }: { request: ManagementOrderRequest }) {
  const by = request.reviewedBy ? ` by ${request.reviewedBy.name}` : '';
  return (
    <Card className="space-y-2 text-sm">
      {request.status === 'CONVERTED' && request.convertedOrder && (
        <>
          <p className="text-ink">
            Converted{by}
            {request.reviewedAt ? ` on ${formatDateTime(request.reviewedAt)}` : ''}.
          </p>
          <p>
            <Link
              to={paths.management.orderDetail(request.convertedOrder.id)}
              className="font-medium text-brand-700 hover:underline"
            >
              Open order {request.convertedOrder.orderNumber}
            </Link>
            <span className="text-ink-muted"> · The order holds the final details, which may differ from the request.</span>
          </p>
        </>
      )}
      {request.status === 'REJECTED' && (
        <>
          <p className="text-ink">
            Rejected{by}
            {request.reviewedAt ? ` on ${formatDateTime(request.reviewedAt)}` : ''}.
          </p>
          <p className="text-ink-muted">Reason shown to the customer: {request.rejectionReason}</p>
        </>
      )}
      {request.status === 'CANCELLED' && (
        <p className="text-ink">
          Cancelled by the customer{request.cancelledAt ? ` on ${formatDateTime(request.cancelledAt)}` : ''}.
        </p>
      )}
    </Card>
  );
}
