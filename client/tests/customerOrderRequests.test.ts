// OR.6 — Customer Order Requests, Customer Portal: pure-logic tests.
// Run: npx --prefix ../server tsx --test tests/customerOrderRequests.test.ts
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CUSTOMER_REQUEST_DEFAULTS,
  customerRequestSchema,
  toCreateCustomerOrderRequest,
  type CustomerRequestFormValues,
} from '../src/pages/customer/requests/customerRequestForm.schema';
import {
  CUSTOMER_REQUEST_STATUS,
  canCancelRequest,
  showRequestsSection,
} from '../src/components/customer/customerRequestPresentation';
import { CUSTOMER_NAV_ITEMS, isCustomerNavItemActive } from '../src/components/customer/customerNavigation';
import { paths } from '../src/routes/paths';
import { PERMISSIONS } from '../src/features/auth/permissions';

const AREA_ID = '11111111-1111-4111-8111-111111111111';

function values(overrides: Partial<CustomerRequestFormValues> = {}): CustomerRequestFormValues {
  return {
    ...CUSTOMER_REQUEST_DEFAULTS,
    receiverName: 'Rana',
    receiverPhone: '03 123 456',
    receiverAreaId: AREA_ID,
    receiverAddress: 'Hamra',
    description: 'Books',
    orderAmount: '125.50',
    ...overrides,
  };
}
const issues = (v: CustomerRequestFormValues) => {
  const r = customerRequestSchema.safeParse(v);
  return r.success ? [] : [...new Set(r.error.issues.map((i) => i.path.join('.')))].sort();
};

describe('New request form', () => {
  test('defaults: 1 package, brought to the company, nothing prefilled', () => {
    assert.equal(CUSTOMER_REQUEST_DEFAULTS.packageCount, '1');
    assert.equal(CUSTOMER_REQUEST_DEFAULTS.parcelIntakePreference, 'ALREADY_AT_COMPANY');
    assert.deepEqual(issues(CUSTOMER_REQUEST_DEFAULTS), [
      'description',
      'orderAmount',
      'receiverAddress',
      'receiverAreaId',
      'receiverName',
      'receiverPhone',
    ]);
  });

  test('valid input passes; invalid values are flagged', () => {
    assert.deepEqual(issues(values()), []);
    assert.deepEqual(issues(values({ orderAmount: '1.005' })), ['orderAmount']);
    assert.deepEqual(issues(values({ orderAmount: '-3' })), ['orderAmount']);
    assert.deepEqual(issues(values({ receiverPhone: 'call me' })), ['receiverPhone']);
    assert.deepEqual(issues(values({ receiverAltPhone: 'abc' })), ['receiverAltPhone']);
    assert.deepEqual(issues(values({ packageCount: '0' })), ['packageCount']);
    assert.deepEqual(issues(values({ packageCount: '2.5' })), ['packageCount']);
    assert.deepEqual(issues(values({ receiverAreaId: '' })), ['receiverAreaId']);
  });

  test('request body: trimmed, optional blanks omitted, money stays a string, no customer id', () => {
    const body = toCreateCustomerOrderRequest(
      values({ receiverName: '  Rana  ', packageCount: '3', receiverBuildingFloor: '   ', customerNotes: ' Fragile ' }),
    );
    assert.equal(body.receiverName, 'Rana');
    assert.equal(body.packageCount, 3);
    assert.equal(body.receiverBuildingFloor, undefined);
    assert.equal(body.customerNotes, 'Fragile');
    assert.equal(body.orderAmount, '125.50');
    assert.equal(typeof body.orderAmount, 'string');
    assert.ok(!('customerId' in body));
    assert.ok(!('deliveryFee' in body));
    assert.equal(toCreateCustomerOrderRequest(values({ packageCount: '' })).packageCount, undefined);
  });
});

describe('Request presentation', () => {
  test('plain customer wording for every status', () => {
    assert.equal(CUSTOMER_REQUEST_STATUS.PENDING.label, 'Waiting for review');
    assert.equal(CUSTOMER_REQUEST_STATUS.CONVERTED.label, 'Order created');
    assert.equal(CUSTOMER_REQUEST_STATUS.REJECTED.label, 'Not accepted');
    assert.equal(CUSTOMER_REQUEST_STATUS.CANCELLED.label, 'Cancelled');
    for (const s of Object.values(CUSTOMER_REQUEST_STATUS)) {
      assert.ok(!/convert/i.test(s.label + s.description), 'no internal "convert" wording');
    }
  });

  test('cancel only while pending', () => {
    assert.equal(canCancelRequest('PENDING'), true);
    for (const s of ['CONVERTED', 'REJECTED', 'CANCELLED'] as const) assert.equal(canCancelRequest(s), false);
  });

  test('My Orders section: shown when enabled or when requests exist; hidden otherwise', () => {
    assert.equal(showRequestsSection(true, 0), true);
    assert.equal(showRequestsSection(false, 3), true);
    assert.equal(showRequestsSection(false, 0), false);
    assert.equal(showRequestsSection(false, undefined), false);
  });
});

describe('Routes + navigation', () => {
  const active = (path: string) => CUSTOMER_NAV_ITEMS.filter((i) => isCustomerNavItemActive(i, path)).map((i) => i.id);

  test('request pages keep My Orders active', () => {
    assert.equal(paths.customer.requestNew, '/customer/requests/new');
    assert.equal(paths.customer.requestDetail('x'), '/customer/requests/x');
    assert.deepEqual(active(paths.customer.requestNew), ['orders']);
    assert.deepEqual(active(paths.customer.requestDetail('abc')), ['orders']);
    assert.deepEqual(active(paths.customer.orders), ['orders']);
  });

  test('client permission constant matches the server code', () => {
    assert.equal(PERMISSIONS.CUSTOMER_ORDER_REQUESTS_MANAGE_OWN, 'customer.order_requests.manage_own');
  });
});
