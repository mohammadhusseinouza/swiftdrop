// OR.5 — Customer Order Requests, Management UI: pure-logic tests.
// Run: npx --prefix ../server tsx --test tests/orderRequestsManagement.test.ts
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  orderRequestAccessText,
  requestToCreateOrderFormValues,
  toMoneyInputValue,
} from '../src/pages/management/order-requests/orderRequestPresentation';
import {
  createOrderSchema,
  toCreateOrderRequest,
} from '../src/pages/management/orders/create/createOrder.schema';
import {
  CUSTOMER_FORM_DEFAULTS,
  buildCustomerFormSchema,
  customerToFormValues,
  toCreateCustomerRequest,
  toUpdateCustomerRequest,
} from '../src/pages/management/customers/customerForm.schema';
import {
  MANAGEMENT_NAVIGATION,
  buildManagementNavigation,
  getActiveManagementNavId,
} from '../src/features/navigation/managementNavigation';
import { getManagementRouteTitle } from '../src/features/navigation/routeTitle';
import { paths } from '../src/routes/paths';
import type { CustomerDetail, ManagementOrderRequest } from '../src/services/domain.types';

const AREA_ID = '11111111-1111-4111-8111-111111111111';
const CUSTOMER_ID = '22222222-2222-4222-8222-222222222222';
const METHOD_ID = '33333333-3333-4333-8333-333333333333';

function request(overrides: Partial<ManagementOrderRequest> = {}): ManagementOrderRequest {
  return {
    id: '44444444-4444-4444-8444-444444444444',
    requestNumber: 'REQ-20261204-ABC123',
    status: 'PENDING',
    receiver: {
      name: 'Rana Haddad',
      phone: '03 123 456',
      altPhone: null,
      area: { id: AREA_ID, name: 'Hamra' },
      address: 'Hamra Street',
      buildingFloor: '3rd',
      mapLink: null,
      instructions: 'Call first',
    },
    package: { description: 'Books', packageCount: 2, packageNotes: null },
    orderAmount: '125.5',
    parcelIntakePreference: 'ALREADY_AT_COMPANY',
    customerNotes: 'Fragile',
    rejectionReason: null,
    submittedAt: '2026-12-04T10:00:00.000Z',
    reviewedAt: null,
    cancelledAt: null,
    convertedOrder: null,
    customer: { id: CUSTOMER_ID, customerNumber: 'CUST-000001', name: 'Acme', isActive: true, orderRequestsEnabled: true },
    reviewedBy: null,
    ...overrides,
  };
}

function issuePaths(values: unknown): string[] {
  const result = createOrderSchema.safeParse(values);
  return result.success ? [] : [...new Set(result.error.issues.map((i) => i.path.join('.')))].sort();
}

describe('toMoneyInputValue — string-only 2-decimal formatting', () => {
  test('pads server decimals without floats', () => {
    assert.equal(toMoneyInputValue('125.5'), '125.50');
    assert.equal(toMoneyInputValue('0'), '0.00');
    assert.equal(toMoneyInputValue('1200'), '1200.00');
    assert.equal(toMoneyInputValue('99.99'), '99.99');
    assert.equal(toMoneyInputValue('999999999999.99'), '999999999999.99');
  });
  test('leaves anything unexpected untouched for the form to report', () => {
    assert.equal(toMoneyInputValue('1.005'), '1.005');
    assert.equal(toMoneyInputValue('-1'), '-1');
    assert.equal(toMoneyInputValue('abc'), 'abc');
  });
});

describe('requestToCreateOrderFormValues — Create Order prefill', () => {
  test('copies only what the customer entered; the customer is the request customer', () => {
    const v = requestToCreateOrderFormValues(request());
    assert.equal(v.customerId, CUSTOMER_ID);
    assert.equal(v.receiverName, 'Rana Haddad');
    assert.equal(v.receiverPhone, '03 123 456');
    assert.equal(v.receiverAltPhone, '');
    assert.equal(v.receiverAreaId, AREA_ID);
    assert.equal(v.receiverBuildingFloor, '3rd');
    assert.equal(v.receiverInstructions, 'Call first');
    assert.equal(v.packageCount, '2');
    assert.equal(v.orderAmount, '125.50');
    assert.equal(v.parcelIntakeMethod, 'ALREADY_AT_COMPANY');
    // Employee-owned fields stay empty / default.
    assert.equal(v.deliveryFee, '');
    assert.equal(v.paymentType, 'CASH_ON_DELIVERY');
    assert.equal(v.prepaidOrderAmount, '0.00');
    assert.equal(v.prepaidDeliveryFee, '0.00');
    assert.equal(v.driverId, '');
    assert.equal(v.parcelCollectionDriverId, '');
  });

  test('seeded values are consistent: only the employee fields are missing', () => {
    const v = requestToCreateOrderFormValues(request());
    assert.deepEqual(issuePaths(v), ['deliveryFee']);
    const completed = { ...v, deliveryFee: '5.00', collectionPaymentMethodId: METHOD_ID };
    assert.deepEqual(issuePaths(completed), []);
    const body = toCreateOrderRequest(createOrderSchema.parse(completed));
    assert.equal(body.customerId, CUSTOMER_ID);
    assert.equal(body.orderAmount, '125.50');
    assert.equal(body.parcelIntakeMethod, 'ALREADY_AT_COMPANY');
  });

  test('DRIVER_COLLECTION preference: the form needs the collection snapshot (prefilled from the customer on mount)', () => {
    const v = requestToCreateOrderFormValues(request({ parcelIntakePreference: 'DRIVER_COLLECTION' }));
    assert.equal(v.parcelIntakeMethod, 'DRIVER_COLLECTION');
    const paths_ = issuePaths({ ...v, deliveryFee: '5.00', collectionPaymentMethodId: METHOD_ID });
    assert.deepEqual(paths_, [
      'parcelCollectionAddress',
      'parcelCollectionAreaId',
      'parcelCollectionContactName',
      'parcelCollectionPhone',
    ]);
  });
});

describe('Customer form — order requests switch', () => {
  const customer = {
    id: CUSTOMER_ID,
    customerNumber: 'CUST-000001',
    name: 'Acme',
    primaryPhone: '+96170000000',
    secondaryPhone: null,
    email: 'a@example.com',
    defaultAddress: null,
    area: null,
    hasPortalAccount: true,
    isActive: true,
    orderRequestsEnabled: true,
    activeOrders: 0,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    notes: null,
    orderSummary: { activeOrders: 0, deliveredOrders: 0, totalOrders: 0 },
  } as unknown as CustomerDetail;

  test('defaults off; edit prefills the current value; update always sends it', () => {
    assert.equal(CUSTOMER_FORM_DEFAULTS.orderRequestsEnabled, false);
    const v = customerToFormValues(customer);
    assert.equal(v.orderRequestsEnabled, true);
    assert.equal(toUpdateCustomerRequest({ ...v, orderRequestsEnabled: false }).orderRequestsEnabled, false);
    assert.equal(toUpdateCustomerRequest(v).orderRequestsEnabled, true);
    assert.equal(buildCustomerFormSchema(true).safeParse(v).success, true);
  });

  test('create never sends it (the backend accepts it on update only)', () => {
    const body = toCreateCustomerRequest({ ...CUSTOMER_FORM_DEFAULTS, name: 'X', primaryPhone: '1', orderRequestsEnabled: true });
    assert.ok(!('orderRequestsEnabled' in body));
  });

  test('overview text', () => {
    assert.deepEqual(orderRequestAccessText({ orderRequestsEnabled: false, hasPortalAccount: true, isActive: true }), { label: 'Off', note: null });
    assert.deepEqual(orderRequestAccessText({ orderRequestsEnabled: true, hasPortalAccount: true, isActive: true }), { label: 'On', note: null });
    assert.equal(orderRequestAccessText({ orderRequestsEnabled: true, hasPortalAccount: false, isActive: true }).note, 'No effect until the customer has a portal login.');
    assert.equal(orderRequestAccessText({ orderRequestsEnabled: true, hasPortalAccount: true, isActive: false }).note, 'Inactive customers cannot submit requests.');
  });
});

describe('Navigation + routes', () => {
  const item = MANAGEMENT_NAVIGATION.flatMap((g) => g.items).find((i) => i.id === 'order-requests');

  test('Order Requests item: Operations, orders.create, points at the queue', () => {
    assert.ok(item);
    assert.equal(item.permission, 'orders.create');
    assert.equal(item.to, paths.management.orderRequests);
    const ops = MANAGEMENT_NAVIGATION.find((g) => g.id === 'operations');
    assert.ok(ops?.items.some((i) => i.id === 'order-requests'));
  });

  test('visible only with orders.create', () => {
    const ids = (perms: string[]) => buildManagementNavigation(perms, 'DISPATCHER').flatMap((g) => g.items.map((i) => i.id));
    assert.ok(ids(['orders.read', 'orders.create']).includes('order-requests'));
    assert.ok(!ids(['orders.read']).includes('order-requests'));
  });

  test('active item and titles', () => {
    assert.equal(getActiveManagementNavId('/management/orders/requests'), 'order-requests');
    assert.equal(getActiveManagementNavId(paths.management.orderRequestDetail('abc')), 'order-requests');
    assert.equal(getActiveManagementNavId('/management/orders/abc'), 'orders');
    assert.equal(getManagementRouteTitle('/management/orders/requests'), 'Order Requests');
    assert.equal(getManagementRouteTitle('/management/orders/requests/abc'), 'Order Request');
    assert.equal(getManagementRouteTitle('/management/orders/abc'), 'Order Details');
  });
});
