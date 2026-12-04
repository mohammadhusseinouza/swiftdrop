# Plan — Customer Order Requests (customer submits → employee reviews → official order)

## Context
Customers today can only *view* orders. The business wants customers to submit the order details they
know (receiver, package, amount); the request then waits in a **review queue in the Management portal**,
where an employee completes the rest (delivery fee, payment type/method, prepaid amounts, intake,
drivers) and **only then is the official order created**. Each customer's access to this is switched
on/off by an employee.

Scope note: `docs/implementation_plan.md` §59 lists "customer self-service order creation" as deferred
beyond V1, CLAUDE.md §69 lists "customer-created delivery orders" as deferred, and `requirements.md` §32
keeps the customer portal view-only. You have now approved it, so
the first step updates the docs before any code is written (CLAUDE.md §2, §62).

Your decisions:
- **Customer enters:** the receiver, the package, the order amount and a pickup preference.
- **Request outcomes:** the employee converts it or rejects it with a reason. The customer can
  cancel while the request is still pending.
- **Management access:** reuses `orders.create`.
- **Delivery:** phased, documentation first.
- **Employee values are final; both are shown.** At conversion the employee may change anything the
  customer entered (amount, receiver, pickup preference). The request keeps the customer's original
  values unchanged, and the customer sees both their request and the final order.
- **No editing.** A PENDING request cannot be edited; the customer cancels it and submits a new one.
- **Request numbers** use `REQ-<YYYYMMDD>-<random>`, the same style as order numbers (not a sequence,
  so customers cannot estimate request volume).
- **Pending cap is a soft limit** (checked before insert; two simultaneous submissions may rarely go
  slightly over it).
- **Order Detail link:** "Created from request REQ-…" is shown to `orders.create` users only.
- **Rate limiting:** the pending cap plus the per-customer switch are the only protection for now; a
  rate limiter stays a Phase 16 hardening item.

## Core design
**A request is NOT an order.** It gets its own table, so the `orders` table never holds incomplete
data. Order numbers, tracking codes, statuses, finance, dashboards, reports and the driver portal
stay untouched until conversion. Conversion uses the existing `createOrder` path, so every order
rule (financial recalculation, payment consistency, parcel-intake rules, driver eligibility,
receiver memory) applies unchanged.

### Database (additive migration `2026xxxx_customer_order_requests`)
- **`customers.order_requests_enabled BOOLEAN NOT NULL DEFAULT false`.** Off for every existing
  customer.
- **New enum `OrderRequestStatus`:** `PENDING | CONVERTED | REJECTED | CANCELLED`.
- **New table `customer_order_requests`:**
  - Identity and status: `id`, `request_number` (UNIQUE, generated `REQ-<YYYYMMDD>-<random>` with
    the same bounded retry on collision as `order_number`), `customer_id` (FK),
    `submitted_by_user_id`, `status`.
  - Receiver snapshot: `receiver_name`, `receiver_phone`, `receiver_alt_phone`, `receiver_area_id`
    (FK areas), `receiver_area` (area name snapshot, like `orders.receiver_area`), `receiver_address`, `receiver_building_floor`, `receiver_map_link`,
    `receiver_instructions`.
  - Package and money: `description`, `package_count`, `package_notes`, `order_amount NUMERIC(14,2)` (same as `orders.order_amount`).
  - `parcel_intake_preference ParcelIntakeMethod`, `customer_notes`.
  - Review fields: `rejection_reason`, `reviewed_by_id`, `reviewed_at`; `cancelled_at` for a
    customer cancellation (a cancel is not a review).
  - `converted_order_id` (FK orders, **UNIQUE**: one request can become at most one order).
  - `created_at`, `updated_at`.
- **CHECK constraints:**
  - CONVERTED ⇔ `converted_order_id` is not null.
  - REJECTED ⇒ a non-blank `rejection_reason`.
  - `order_amount >= 0`.
- **Indexes:** `(status, created_at)` and `(customer_id, created_at)`.
- **Permission rows for the CUSTOMER role:** `customer.order_requests.manage_own` (and ADMIN, which holds every permission; insert, on
  conflict do nothing). Every existing test that asserts "catalog = 35" gets updated.
- **Prisma:** schema synced; hand-written idempotent SQL with names from `prisma migrate diff`
  (never `migrate dev`: local dev is not baselined); local dev gets it via `prisma db execute`.
  No resets.

### Backend
1. **Toggle.**
   - Add `orderRequestsEnabled` to `UpdateCustomerSchema` (`server/src/modules/customers/customer.schema.ts`).
   - `updateCustomer` (`customer.service.ts`) handles it: diff, update data, DTOs, and a dedicated
     audit action (`CUSTOMER_ORDER_REQUESTS_ENABLED` / `_DISABLED`).
   - Permission: `customers.update`.
2. **Customer endpoints**, a new module `server/src/modules/customer-order-requests/`, mounted at
   `/api/v1/customer/me`:
   - **Guards:** `authenticate`, then `requirePortal("customer")`, then
     `authorize("customer.order_requests.manage_own")`. The customer comes from
     `getCustomerProfileForUser` (`auth/ownership.service.ts`) and is never taken from the client.
   - **Endpoints:**
     - `GET /order-request-options` returns `{ enabled, areas: [{id, name}] }` (active areas only;
       the customer can't read `/settings/areas`).
     - `GET /order-requests` (paginated, own requests only) and `GET /order-requests/:id`
       (another customer's request → 404).
     - `POST /order-requests` requires an active customer and `order_requests_enabled`; otherwise
       403 `ORDER_REQUESTS_DISABLED`.
       - Body validation reuses `receiverPhoneSchema`, Decimal money parsing and the area check.
       - A pending cap (constant, 50 PENDING per customer) is an anti-spam guard. It is a soft
         limit: count-then-insert, no lock. There is no rate limiter in the repo (deferred to
         Phase 16).
     - There is no edit endpoint: a PENDING request is immutable for the customer.
     - `POST /order-requests/:id/cancel` only works while PENDING (conditional update, 409 otherwise).
   - **Customer-safe DTO:** the customer's original submitted values, status, the rejection reason,
     and the converted order's number and tracking code (the customer opens the order itself through
     the existing `/customer/me/orders/:id`). No reviewer identity, no fee or financial internals.
3. **Management endpoints**, `/api/v1/order-requests`, all `orders.create`:
   - `GET /` (status filter, search by request number / receiver / phone / customer, pagination),
     `GET /pending-count`, `GET /:id`.
   - **`POST /:id/reject`** `{ reason }` uses a conditional `PENDING → REJECTED` update and writes an
     audit row.
   - **`POST /:id/convert`** takes the full employee-completed body in the existing
     `OrderCreateFoundationSchema` shape.
     - The server forces `customerId` from the request.
     - `orders.assign` is still required when drivers are set (same check as
       `order.controller.ts:48-60`).
4. **Atomic conversion.** Extend `createOrder` (`server/src/modules/orders/order.service.ts:856`) with
   an optional `{ onCreatedTx(tx, order) }` hook that runs inside its existing transaction. No other
   behaviour changes.
   - The hook runs a conditional update: `UPDATE customer_order_requests SET status=CONVERTED,
     converted_order_id, reviewed_by_id, reviewed_at WHERE id=? AND status='PENDING'`.
   - If no row is updated, it throws 409 `ORDER_REQUEST_NOT_PENDING`, which rolls back the whole
     order.
   - A P2002 on the UNIQUE `converted_order_id` is caught by the hook and also thrown as 409
     `ORDER_REQUEST_NOT_PENDING`. Without that, `createOrder`'s catch maps every non-identifier P2002
     to 500 `INTERNAL_ERROR`.
   - `createOrder` retries the whole transaction on an `order_number`/`tracking_code` collision, so
     the hook may run more than once; each failed attempt is rolled back, so this is safe.
   - Conversion never modifies the request's customer-entered columns; the order holds the
     employee's final values.
   - Concurrent or double converts therefore produce exactly one order (the UNIQUE
     `converted_order_id` is the backstop).
   - Audit action `ORDER_REQUEST_CONVERTED`. `created_by_id` = the employee.
   - The order itself has no new column: the link is `converted_order_id`. The management order
     detail response gets an additive `sourceRequest { id, requestNumber }` field, filled only when
     the actor has `orders.create` (null otherwise).
5. **Permission catalog:** `customer.order_requests.manage_own` is granted to CUSTOMER and ADMIN
   (ADMIN holds every permission), like the existing `customer.*_own` codes; the Settings role
   matrix never makes `customer.*` codes assignable to DISPATCHER / FINANCE.
6. **Turning the toggle off** blocks new submissions only. Requests already PENDING stay reviewable;
   this rule will be written into the requirements.

### Management UI
- **Customer Detail:**
  - A checkbox "Can submit order requests" in the Portal access section of `CustomerFormDialog.tsx`
    (`customerForm.schema.ts`).
  - Shown read-only in `OverviewTab` (`customerDetailTabs.tsx`), with a hint when the customer has no
    portal login.
- **Navigation:** an "Order Requests" item under Operations in
  `features/navigation/managementNavigation.ts`, with a pending-count badge. `ManagementLayout.tsx`
  passes the badge into `AppSidebar`, which already supports `badge`.
- **Routes:** `orders/requests` and `orders/requests/:id` in `routes/routeTree.tsx` (before
  `orders/:id`), with paths added to `paths.ts`. Both use `permitted(P.ORDERS_CREATE, …)`.
- **List page:** reuses the `DataTable` / `FilterBar` / pagination patterns from the Orders list.
- **Review page:**
  - Do the `CreateOrderForm` extraction as a separate first step of OR.5, and confirm Create Order is
    unchanged (tests + manual check) before building the review page on it.
  - Pull the body of `pages/management/orders/create/CreateOrderPage.tsx` out into
    `CreateOrderForm`, which takes `defaultValues`, a locked customer and an `onSubmit` prop.
  - Create Order keeps its current behaviour.
  - The review page passes values built from the request and submits to `/convert`.
  - The customer's original request is shown read-only beside the form, plus a Reject dialog with a
    reason.
  - Watch out: the form's reset effects at `:213-264` mean seeded values must already be consistent.
- **RTK Query:** new `orderRequestsApi.ts` with an `OrderRequest` tag. Converting invalidates
  `OrderRequest`, `Order` LIST and `Driver`.

### Customer Portal UI
- **My Orders:** a "New request" action in the page header, shown only when `options.enabled`, plus a
  "Requests" section listing requests with their status.
- **Routes:** `/customer/requests/new` (form: receiver with area select, package, amount, pickup
  preference, notes) and `/customer/requests/:id` (status, rejection reason, Cancel while pending,
  link to the order once converted).
- New `customerOrderRequestsApi.ts` with a `CustomerOrderRequest` tag. Plain wording; no financial
  fields beyond the amount the customer entered.

## Phases (one session each, human review between, per CLAUDE.md §53/§58)
1. **OR.1 Docs:**
   - `requirements.md` gets a new §57 (rules above, including the toggle-off rule, the pending cap,
     the customer-visible fields and audit).
   - `implementation_plan.md` gets a new §64, plus a §59 note.
   - CLAUDE.md §69: remove/annotate "customer-created delivery orders" (now approved as requests).
   - `page_structure.md` (management and customer pages) and a new CLAUDE.md section (§78) with
     its status line.
2. **OR.2 Database:** migration + Prisma, `db-inspect` check, zero drift.
3. **OR.3 Backend, customer side:** the toggle and the customer endpoints, with tests.
4. **OR.4 Backend, management side:** list / count / reject / convert via the `createOrder` hook, with
   tests (deep review gate: conversion atomicity).
5. **OR.5 Management UI:** toggle, nav + badge, list, review/convert, reject.
6. **OR.6 Customer Portal UI:** request form, list and detail.
7. **OR.7 Regression:** full backend + client tests, visual check at 390/768/1280, flag-off customers
   unchanged.

## Verification
- **Backend integration tests:**
  - Submitting while disabled → 403.
  - Inactive customer → 403.
  - Another customer's request → 404.
  - A management user without `orders.create` → 403.
  - Cancelling or rejecting a non-pending request → 409.
  - Converting twice, sequentially and concurrently with `Promise.all` → exactly one order, and the
    second call gets 409.
  - Converting a rejected request → 409.
  - The converted order has server-recalculated money, `created_by` = the employee, receiver memory
    is remembered, and an audit row exists.
  - Toggling is audited.
  - Request numbers match `REQ-<YYYYMMDD>-<random>`.
  - No edit endpoint exists; the request's customer-entered values are unchanged after a conversion
    that altered them.
  - `sourceRequest` is present for `orders.create` users and null for users without it.
- **Unchanged behaviour:** `POST /orders` without the hook behaves exactly as before (existing order
  tests pass).
- **Checks:** client typecheck/build plus client tests; new tests cover form prefill and the toggle
  visibility.
- **Manual / Playwright on local free ports** (backend now on 3001):
  1. Enable the toggle for customer@swiftdrop.test.
  2. The customer submits a request.
  3. The badge shows 1.
  4. admin@swiftdrop.test completes and converts it.
  5. The order appears in Orders and in the customer's My Orders.
  6. Repeat with a rejection: the customer sees the reason.
