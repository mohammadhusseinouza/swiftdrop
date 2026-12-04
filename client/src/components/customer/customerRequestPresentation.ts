import type { OrderRequestStatus } from '../../services/domain.types';

/**
 * Customer Order Requests — Customer Portal wording (OR.6, requirements §57.5).
 * Plain language; no internal terms (no "convert", no reviewer identity).
 * Pure: unit-tested in client/tests/customerOrderRequests.test.ts.
 */

export type RequestPillTone = 'warning' | 'success' | 'danger' | 'neutral';

export const CUSTOMER_REQUEST_STATUS: Record<
  OrderRequestStatus,
  { label: string; tone: RequestPillTone; description: string }
> = {
  PENDING: {
    label: 'Waiting for review',
    tone: 'warning',
    description: 'Our team will review your request and create the order. You can still cancel it.',
  },
  CONVERTED: {
    label: 'Order created',
    tone: 'success',
    description: 'Your request is now an order. The order shows the final details, which may differ from your request.',
  },
  REJECTED: {
    label: 'Not accepted',
    tone: 'danger',
    description: 'We could not accept this request.',
  },
  CANCELLED: {
    label: 'Cancelled',
    tone: 'neutral',
    description: 'You cancelled this request.',
  },
};

export const CUSTOMER_PICKUP_LABEL: Record<'ALREADY_AT_COMPANY' | 'DRIVER_COLLECTION', string> = {
  ALREADY_AT_COMPANY: 'I will bring it to the company',
  DRIVER_COLLECTION: 'Collect it from me',
};

/** Only a request still waiting for review can be cancelled (server-enforced too). */
export function canCancelRequest(status: OrderRequestStatus): boolean {
  return status === 'PENDING';
}

/**
 * Whether My Orders shows the "Your requests" section: when the customer can
 * submit, or already has requests (they stay visible after the switch is off).
 */
export function showRequestsSection(enabled: boolean, totalRequests: number | undefined): boolean {
  return enabled || (totalRequests ?? 0) > 0;
}
