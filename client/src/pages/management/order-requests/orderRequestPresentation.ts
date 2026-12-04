import type { BadgeTone } from '../../../components/ui/Badge';
import type { ManagementOrderRequest, OrderRequestStatus } from '../../../services/domain.types';
import {
  CREATE_ORDER_DEFAULTS,
  type CreateOrderFormValues,
} from '../orders/create/createOrder.schema';

/**
 * Customer Order Requests — Management presentation + Create Order prefill
 * (OR.5, requirements §57). Pure functions only (unit-tested in
 * client/tests/orderRequestsManagement.test.ts).
 */

export const ORDER_REQUEST_STATUS_LABEL: Record<OrderRequestStatus, string> = {
  PENDING: 'Pending review',
  CONVERTED: 'Converted',
  REJECTED: 'Rejected',
  CANCELLED: 'Cancelled',
};

export const ORDER_REQUEST_STATUS_TONE: Record<OrderRequestStatus, BadgeTone> = {
  PENDING: 'warning',
  CONVERTED: 'success',
  REJECTED: 'danger',
  CANCELLED: 'neutral',
};

export const ORDER_REQUEST_STATUS_FILTERS: ReadonlyArray<{ value: OrderRequestStatus | ''; label: string }> = [
  { value: 'PENDING', label: 'Pending review' },
  { value: 'CONVERTED', label: 'Converted' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'CANCELLED', label: 'Cancelled' },
  { value: '', label: 'All' },
];

export const PICKUP_PREFERENCE_LABEL: Record<ManagementOrderRequest['parcelIntakePreference'], string> = {
  ALREADY_AT_COMPANY: 'Customer brings it to the company',
  DRIVER_COLLECTION: 'Collect it from the customer',
};

/**
 * A server decimal string ("125.5", "0", "1200") as a 2-decimal money input
 * value ("125.50", "0.00", "1200.00"). String manipulation only — never a
 * float. Anything that is not a plain non-negative decimal is returned as-is so
 * the form's own validation reports it.
 */
export function toMoneyInputValue(amount: string): string {
  const match = /^(\d+)(?:\.(\d*))?$/.exec(amount.trim());
  if (!match) return amount;
  const [, whole, fraction = ''] = match;
  if (fraction.length > 2) return amount;
  return `${whole}.${fraction.padEnd(2, '0')}`;
}

/**
 * Create Order form values seeded from a request. Only what the customer
 * entered is prefilled; the employee completes the rest (delivery fee, payment,
 * drivers). Payment type stays Cash on Delivery and the intake method follows
 * the customer's preference, so the form's normalization effects keep these
 * values on mount (prepaid amounts are already 0; DRIVER_COLLECTION then
 * prefills the collection snapshot from the customer, as on Create Order).
 */
export function requestToCreateOrderFormValues(request: ManagementOrderRequest): CreateOrderFormValues {
  return {
    ...CREATE_ORDER_DEFAULTS,
    customerId: request.customer.id,
    receiverName: request.receiver.name,
    receiverPhone: request.receiver.phone,
    receiverAltPhone: request.receiver.altPhone ?? '',
    receiverAreaId: request.receiver.area.id,
    receiverAddress: request.receiver.address,
    receiverBuildingFloor: request.receiver.buildingFloor ?? '',
    receiverMapLink: request.receiver.mapLink ?? '',
    receiverInstructions: request.receiver.instructions ?? '',
    description: request.package.description,
    packageCount: String(request.package.packageCount),
    packageNotes: request.package.packageNotes ?? '',
    orderAmount: toMoneyInputValue(request.orderAmount),
    parcelIntakeMethod: request.parcelIntakePreference,
  };
}

/** Customer Overview: read-only state of the order-requests switch. */
export function orderRequestAccessText(customer: {
  orderRequestsEnabled: boolean;
  hasPortalAccount: boolean;
  isActive: boolean;
}): { label: string; note: string | null } {
  if (!customer.orderRequestsEnabled) return { label: 'Off', note: null };
  if (!customer.hasPortalAccount) {
    return { label: 'On', note: 'No effect until the customer has a portal login.' };
  }
  if (!customer.isActive) {
    return { label: 'On', note: 'Inactive customers cannot submit requests.' };
  }
  return { label: 'On', note: null };
}
