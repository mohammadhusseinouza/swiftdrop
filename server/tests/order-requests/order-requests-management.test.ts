import "../helpers/setup";
import { randomUUID } from "node:crypto";
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import type { Express } from "express";
import { createApp } from "../../src/app";
import { prisma } from "../../src/db/prisma";
import {
  cleanupTestArea,
  cleanupTestCustomerRecord,
  cleanupTestOrder,
  cleanupTestUser,
  createTestArea,
  createTestUser,
  loginTestUser,
  seedCustomerRecord,
  seedDriverRecord,
  type TestUser,
} from "../helpers/fixtures";

// ============================================================
// OR.4 — Customer Order Requests, Management side (requirements §57.4 / §57.6).
// DEEP REVIEW GATE: conversion atomicity — exactly one order per request, the
// order rolls back whenever the request cannot become CONVERTED.
// ============================================================

const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const MGMT = "/api/v1/order-requests";
const CUSTOMER = "/api/v1/customer/me";

describe("Customer Order Requests — Management side (OR.4)", () => {
  let app: Express;
  let admin: TestUser;
  let dispatcher: TestUser;
  let finance: TestUser;
  let createOnly: TestUser;
  let customerUser: TestUser;
  let otherCustomerUser: TestUser;
  let driverUser: TestUser;
  const tokens: Record<string, string> = {};
  let area: { id: string; name: string };
  let customerId: string;
  let otherCustomerId: string;
  let driverId: string;
  let cashMethodId: string;
  const tempRoleCode = `_TEST_OR4_${randomUUID().slice(0, 8)}`;
  let tempRoleId: string;

  const requestBody = (overrides: Record<string, unknown> = {}) => ({
    receiverName: "Karim Saad",
    receiverPhone: "03 765 432",
    receiverAreaId: area.id,
    receiverAddress: "Achrafieh, Sassine Square",
    description: "Shoes",
    packageCount: 1,
    orderAmount: "125.50",
    parcelIntakePreference: "ALREADY_AT_COMPANY",
    ...overrides,
  });

  async function submitRequest(overrides: Record<string, unknown> = {}): Promise<{ id: string; requestNumber: string }> {
    const res = await request(app).post(`${CUSTOMER}/order-requests`).set(auth(tokens.customer)).send(requestBody(overrides));
    assert.equal(res.status, 201, JSON.stringify(res.body));
    return res.body.data;
  }

  /** A complete employee Create Order body, prefilled from the request. */
  const convertBody = (overrides: Record<string, unknown> = {}) => ({
    orderType: "DELIVERY_ONLY",
    paymentType: "CASH_ON_DELIVERY",
    receiverName: "Karim Saad",
    receiverPhone: "03 765 432",
    receiverAreaId: area.id,
    receiverAddress: "Achrafieh, Sassine Square",
    description: "Shoes",
    packageCount: 1,
    orderAmount: "125.50",
    deliveryFee: "5.00",
    collectionPaymentMethodId: cashMethodId,
    parcelIntakeMethod: "ALREADY_AT_COMPANY",
    ...overrides,
  });

  const convert = (id: string, body: Record<string, unknown> = convertBody(), token = tokens.admin) =>
    request(app).post(`${MGMT}/${id}/convert`).set(auth(token)).send(body);

  const ordersOf = (cid: string) => prisma.orders.count({ where: { customer_id: cid } });

  before(async () => {
    app = createApp();
    admin = await createTestUser("ADMIN");
    dispatcher = await createTestUser("DISPATCHER");
    finance = await createTestUser("FINANCE");
    customerUser = await createTestUser("CUSTOMER");
    otherCustomerUser = await createTestUser("CUSTOMER");
    driverUser = await createTestUser("DRIVER");

    // A role holding orders.create (and orders.read) but NOT orders.assign.
    const role = await prisma.roles.create({ data: { code: tempRoleCode, name: "OR4 create-only" } });
    tempRoleId = role.id;
    const perms = await prisma.permissions.findMany({ where: { code: { in: ["orders.create", "orders.read"] } } });
    await prisma.role_permissions.createMany({ data: perms.map((p) => ({ role_id: role.id, permission_id: p.id })) });
    createOnly = await createTestUser(tempRoleCode);

    for (const [key, u] of Object.entries({ admin, dispatcher, finance, createOnly, customer: customerUser, otherCustomer: otherCustomerUser })) {
      const login = await loginTestUser(app, u.email, u.password);
      tokens[key] = login.accessToken as string;
      assert.ok(tokens[key], `missing token: ${key}`);
    }

    area = await createTestArea();
    customerId = await seedCustomerRecord(admin.id, { name: "OR4 Customer", portalUserId: customerUser.id });
    otherCustomerId = await seedCustomerRecord(admin.id, { name: "OR4 Other", portalUserId: otherCustomerUser.id });
    await prisma.customers.updateMany({ where: { id: { in: [customerId, otherCustomerId] } }, data: { order_requests_enabled: true } });
    driverId = await seedDriverRecord(driverUser.id);
    cashMethodId = (await prisma.payment_methods.findFirstOrThrow({ where: { code: "CASH" } })).id;
  });

  after(async () => {
    const orders = await prisma.orders.findMany({
      where: { customer_id: { in: [customerId, otherCustomerId] } },
      select: { id: true },
    });
    for (const o of orders) await cleanupTestOrder(o.id);
    for (const id of [customerId, otherCustomerId]) await cleanupTestCustomerRecord(id);
    await cleanupTestArea(area.id);
    for (const u of [dispatcher, finance, createOnly, customerUser, otherCustomerUser, driverUser]) await cleanupTestUser(u.id);
    await prisma.role_permissions.deleteMany({ where: { role_id: tempRoleId } });
    await prisma.roles.deleteMany({ where: { id: tempRoleId } });
    await cleanupTestUser(admin.id);
  });

  // ===========================================================
  describe("authorization", () => {
    test("without orders.create (FINANCE, CUSTOMER) -> 403 everywhere; unauthenticated -> 401", async () => {
      const r = await submitRequest();
      for (const key of ["finance", "customer"]) {
        const t = tokens[key];
        assert.equal((await request(app).get(MGMT).set(auth(t))).status, 403, `${key} list`);
        assert.equal((await request(app).get(`${MGMT}/pending-count`).set(auth(t))).status, 403, `${key} count`);
        assert.equal((await request(app).get(`${MGMT}/${r.id}`).set(auth(t))).status, 403, `${key} get`);
        assert.equal((await request(app).post(`${MGMT}/${r.id}/reject`).set(auth(t)).send({ reason: "x" })).status, 403);
        assert.equal((await convert(r.id, convertBody(), t)).status, 403, `${key} convert`);
      }
      assert.equal((await request(app).get(MGMT)).status, 401);
      const row = await prisma.customer_order_requests.findUniqueOrThrow({ where: { id: r.id } });
      assert.equal(row.status, "PENDING");
    });

    test("unknown id -> 404; non-UUID -> 400", async () => {
      const missing = "00000000-0000-4000-8000-000000000000";
      assert.equal((await request(app).get(`${MGMT}/${missing}`).set(auth(tokens.dispatcher))).status, 404);
      assert.equal((await convert(missing)).status, 404);
      assert.equal((await request(app).get(`${MGMT}/nope`).set(auth(tokens.dispatcher))).status, 400);
    });
  });

  // ===========================================================
  describe("queue", () => {
    test("list (oldest first), search, status filter, pending count", async () => {
      const a = await submitRequest({ receiverName: "Queue Alpha", receiverPhone: "70 101 101" });
      const b = await submitRequest({ receiverName: "Queue Beta" });

      const all = await request(app).get(`${MGMT}?status=PENDING&limit=100`).set(auth(tokens.dispatcher));
      assert.equal(all.status, 200);
      const ids = all.body.data.map((x: { id: string }) => x.id);
      assert.ok(ids.indexOf(a.id) < ids.indexOf(b.id), "oldest first");
      const item = all.body.data.find((x: { id: string }) => x.id === a.id);
      assert.deepEqual(item.customer, {
        id: customerId,
        customerNumber: item.customer.customerNumber,
        name: "OR4 Customer",
        isActive: true,
        orderRequestsEnabled: true,
      });
      assert.equal(item.reviewedBy, null);

      for (const term of [a.requestNumber, "queue alpha", "70 101 101"]) {
        const res = await request(app).get(`${MGMT}?search=${encodeURIComponent(term)}`).set(auth(tokens.dispatcher));
        assert.deepEqual(res.body.data.map((x: { id: string }) => x.id), [a.id], term);
      }
      const byCustomer = await request(app).get(`${MGMT}?search=OR4%20Customer&limit=100`).set(auth(tokens.dispatcher));
      assert.ok(byCustomer.body.data.some((x: { id: string }) => x.id === b.id));

      const count = await request(app).get(`${MGMT}/pending-count`).set(auth(tokens.dispatcher));
      assert.equal(count.status, 200);
      assert.equal(count.body.data.pending, await prisma.customer_order_requests.count({ where: { status: "PENDING" } }));
    });
  });

  // ===========================================================
  describe("reject", () => {
    test("blank reason -> 400; reject -> REJECTED + reviewer + audit; customer sees the reason; again -> 409", async () => {
      const r = await submitRequest();
      assert.equal((await request(app).post(`${MGMT}/${r.id}/reject`).set(auth(tokens.dispatcher)).send({ reason: "  " })).status, 400);

      const res = await request(app).post(`${MGMT}/${r.id}/reject`).set(auth(tokens.dispatcher)).send({ reason: "We do not serve this area" });
      assert.equal(res.status, 200, JSON.stringify(res.body));
      assert.equal(res.body.data.status, "REJECTED");
      assert.equal(res.body.data.rejectionReason, "We do not serve this area");
      assert.equal(res.body.data.reviewedBy.id, dispatcher.id);

      const audit = await prisma.audit_logs.findMany({ where: { entity_type: "ORDER_REQUEST", entity_id: r.id, action: "ORDER_REQUEST_REJECTED" } });
      assert.equal(audit.length, 1);
      assert.equal(audit[0].actor_user_id, dispatcher.id);

      const seen = await request(app).get(`${CUSTOMER}/order-requests/${r.id}`).set(auth(tokens.customer));
      assert.equal(seen.body.data.rejectionReason, "We do not serve this area");
      assert.ok(!JSON.stringify(seen.body).includes(dispatcher.id));

      const again = await request(app).post(`${MGMT}/${r.id}/reject`).set(auth(tokens.dispatcher)).send({ reason: "twice" });
      assert.equal(again.status, 409);
      assert.equal(again.body.error.details.reason, "ORDER_REQUEST_NOT_PENDING");
    });

    test("converting a rejected or cancelled request -> 409, no order", async () => {
      const rejected = await submitRequest();
      await request(app).post(`${MGMT}/${rejected.id}/reject`).set(auth(tokens.admin)).send({ reason: "no" });
      const cancelled = await submitRequest();
      await request(app).post(`${CUSTOMER}/order-requests/${cancelled.id}/cancel`).set(auth(tokens.customer));

      const before = await ordersOf(customerId);
      for (const id of [rejected.id, cancelled.id]) {
        const res = await convert(id);
        assert.equal(res.status, 409);
        assert.equal(res.body.error.details.reason, "ORDER_REQUEST_NOT_PENDING");
      }
      assert.equal(await ordersOf(customerId), before);
    });
  });

  // ===========================================================
  describe("convert", () => {
    test("creates the order through createOrder: forced customer, server money, employee's values; request unchanged", async () => {
      const r = await submitRequest({ orderAmount: "125.50" });
      const before = await ordersOf(customerId);
      const res = await convert(
        r.id,
        convertBody({
          customerId: otherCustomerId, // ignored: the request's customer is forced
          orderAmount: "150.00", // the employee's value is final
          deliveryFee: "7.50",
          amountToCollect: "1.00", // never accepted from the client
        })
      );
      assert.equal(res.status, 201, JSON.stringify(res.body));
      const { order, request: req } = res.body.data;

      assert.equal(order.customer.id, customerId);
      assert.equal(await ordersOf(customerId), before + 1);
      assert.equal(await ordersOf(otherCustomerId), 0);

      const row = await prisma.orders.findUniqueOrThrow({ where: { id: order.id } });
      assert.equal(row.order_amount.toString(), "150");
      assert.equal(row.delivery_fee.toString(), "7.5");
      assert.equal(row.amount_to_collect.toString(), "157.5");
      assert.equal(row.created_by_id, admin.id);
      assert.equal(row.status, "RECEIVED");
      const history = await prisma.order_status_history.findMany({ where: { order_id: order.id } });
      assert.deepEqual(history.map((h) => [h.to_status, h.changed_by_id]), [["RECEIVED", admin.id]]);

      assert.equal(req.status, "CONVERTED");
      assert.equal(req.orderAmount, "125.5", "the request keeps the customer's original amount");
      assert.deepEqual(req.convertedOrder, { id: order.id, orderNumber: row.order_number, trackingCode: row.tracking_code });
      assert.equal(req.reviewedBy.id, admin.id);

      const remembered = await prisma.customer_receivers.count({ where: { customer_id: customerId, phone: "03 765 432" } });
      assert.equal(remembered, 1, "receiver memory saved by createOrder");

      const audit = await prisma.audit_logs.findFirstOrThrow({
        where: { entity_type: "ORDER_REQUEST", entity_id: r.id, action: "ORDER_REQUEST_CONVERTED" },
      });
      assert.equal(audit.actor_user_id, admin.id);
      assert.deepEqual(audit.metadata, { requestOrderAmount: "125.5", orderAmount: "150" });

      // The customer sees the link and can open the order in My Orders.
      const seen = await request(app).get(`${CUSTOMER}/order-requests/${r.id}`).set(auth(tokens.customer));
      assert.equal(seen.body.data.convertedOrder.id, order.id);
      assert.equal((await request(app).get(`${CUSTOMER}/orders/${order.id}`).set(auth(tokens.customer))).status, 200);
    });

    test("sourceRequest on GET /orders/:id: orders.create users only", async () => {
      const r = await submitRequest();
      const res = await convert(r.id);
      assert.equal(res.status, 201);
      const orderId = res.body.data.order.id;

      const asDispatcher = await request(app).get(`/api/v1/orders/${orderId}`).set(auth(tokens.dispatcher));
      assert.deepEqual(asDispatcher.body.data.sourceRequest, { id: r.id, requestNumber: r.requestNumber });

      const asFinance = await request(app).get(`/api/v1/orders/${orderId}`).set(auth(tokens.finance));
      assert.equal(asFinance.status, 200);
      assert.equal(asFinance.body.data.sourceRequest, null);
    });

    test("an ordinary order has sourceRequest null; POST /orders response shape is unchanged", async () => {
      const created = await request(app)
        .post("/api/v1/orders")
        .set(auth(tokens.admin))
        .send({ ...convertBody(), customerId });
      assert.equal(created.status, 201, JSON.stringify(created.body));
      assert.ok(!("sourceRequest" in created.body.data));
      const detail = await request(app).get(`/api/v1/orders/${created.body.data.id}`).set(auth(tokens.admin));
      assert.equal(detail.body.data.sourceRequest, null);
    });

    test("second conversion -> 409 and no second order", async () => {
      const r = await submitRequest();
      assert.equal((await convert(r.id)).status, 201);
      const before = await ordersOf(customerId);
      const second = await convert(r.id);
      assert.equal(second.status, 409);
      assert.equal(second.body.error.details.reason, "ORDER_REQUEST_NOT_PENDING");
      assert.equal(await ordersOf(customerId), before);
    });

    test("CONCURRENT conversions -> exactly one order; the losers' orders are rolled back", async () => {
      for (let round = 0; round < 3; round++) {
        const r = await submitRequest();
        const before = await ordersOf(customerId);
        const results = await Promise.all([1, 2, 3, 4].map(() => convert(r.id)));
        const statuses = results.map((x) => x.status).sort();
        assert.deepEqual(statuses, [201, 409, 409, 409], JSON.stringify(results.map((x) => x.body)));
        assert.equal(await ordersOf(customerId), before + 1, "exactly one order");

        const winner = results.find((x) => x.status === 201)!.body.data.order.id;
        const row = await prisma.customer_order_requests.findUniqueOrThrow({ where: { id: r.id } });
        assert.equal(row.status, "CONVERTED");
        assert.equal(row.converted_order_id, winner);
        const audits = await prisma.audit_logs.count({
          where: { entity_type: "ORDER_REQUEST", entity_id: r.id, action: "ORDER_REQUEST_CONVERTED" },
        });
        assert.equal(audits, 1);
      }
    });

    test("DETERMINISTIC: request changes after the pre-check -> the hook refuses and the order is rolled back", async () => {
      const r = await submitRequest();
      const before = await ordersOf(customerId);
      const orderIdsBefore = new Set(
        (await prisma.orders.findMany({ where: { customer_id: customerId }, select: { id: true } })).map((o) => o.id)
      );

      // Hold the request row lock, let the conversion pass its PENDING pre-check
      // and block inside createOrder's transaction on the hook's conditional
      // update, then cancel the request and release the lock.
      let conversion!: Promise<request.Response>;
      await prisma.$transaction(
        async (tx) => {
          await tx.$queryRaw`SELECT id FROM customer_order_requests WHERE id = ${r.id}::uuid FOR UPDATE`;
          conversion = convert(r.id).then((res) => res);
          await new Promise((resolve) => setTimeout(resolve, 1500));
          await tx.customer_order_requests.update({
            where: { id: r.id },
            data: { status: "CANCELLED", cancelled_at: new Date() },
          });
        },
        { timeout: 15000 }
      );
      const res = await conversion;

      assert.equal(res.status, 409, JSON.stringify(res.body));
      assert.equal(res.body.error.details.reason, "ORDER_REQUEST_NOT_PENDING");
      assert.equal(await ordersOf(customerId), before, "the order created inside the transaction was rolled back");
      const after = await prisma.orders.findMany({ where: { customer_id: customerId }, select: { id: true } });
      assert.ok(after.every((o) => orderIdsBefore.has(o.id)));
      assert.equal(
        await prisma.order_status_history.count({ where: { order_id: { notIn: [...orderIdsBefore] }, orders: { customer_id: customerId } } }),
        0
      );
      const row = await prisma.customer_order_requests.findUniqueOrThrow({ where: { id: r.id } });
      assert.equal(row.status, "CANCELLED");
      assert.equal(row.converted_order_id, null);
    });

    test("convert vs. customer cancel racing -> one outcome, never both", async () => {
      const r = await submitRequest();
      const before = await ordersOf(customerId);
      const [conv, cancel] = await Promise.all([
        convert(r.id),
        request(app).post(`${CUSTOMER}/order-requests/${r.id}/cancel`).set(auth(tokens.customer)),
      ]);
      const row = await prisma.customer_order_requests.findUniqueOrThrow({ where: { id: r.id } });
      if (conv.status === 201) {
        assert.equal(cancel.status, 409);
        assert.equal(row.status, "CONVERTED");
        assert.equal(await ordersOf(customerId), before + 1);
      } else {
        assert.equal(conv.status, 409);
        assert.equal(cancel.status, 200);
        assert.equal(row.status, "CANCELLED");
        assert.equal(await ordersOf(customerId), before);
      }
    });

    test("an invalid order is refused and the request stays PENDING (no order)", async () => {
      const r = await submitRequest();
      const before = await ordersOf(customerId);
      // Missing delivery fee -> body validation; ALREADY_PAID with money left to collect -> service rule.
      const missingFee = await convert(r.id, convertBody({ deliveryFee: undefined }));
      assert.equal(missingFee.status, 400);
      const inconsistent = await convert(r.id, convertBody({ paymentType: "ALREADY_PAID" }));
      assert.ok([400, 409].includes(inconsistent.status), `got ${inconsistent.status}`);

      await prisma.customers.update({ where: { id: customerId }, data: { is_active: false } });
      try {
        const inactive = await convert(r.id);
        assert.ok(inactive.status >= 400 && inactive.status < 500, `got ${inactive.status}`);
      } finally {
        await prisma.customers.update({ where: { id: customerId }, data: { is_active: true } });
      }

      assert.equal(await ordersOf(customerId), before);
      const row = await prisma.customer_order_requests.findUniqueOrThrow({ where: { id: r.id } });
      assert.equal(row.status, "PENDING");
      assert.equal(row.converted_order_id, null);
    });

    test("assigning a driver needs orders.assign (same rule as POST /orders)", async () => {
      const r = await submitRequest();
      const before = await ordersOf(customerId);
      const denied = await convert(r.id, convertBody({ deliveryDriverId: driverId }), tokens.createOnly);
      assert.equal(denied.status, 403);
      assert.equal(await ordersOf(customerId), before);
      assert.equal((await prisma.customer_order_requests.findUniqueOrThrow({ where: { id: r.id } })).status, "PENDING");

      const withoutDriver = await convert(r.id, convertBody(), tokens.createOnly);
      assert.equal(withoutDriver.status, 201, JSON.stringify(withoutDriver.body));

      const r2 = await submitRequest();
      const assigned = await convert(r2.id, convertBody({ deliveryDriverId: driverId }), tokens.dispatcher);
      assert.equal(assigned.status, 201, JSON.stringify(assigned.body));
      const row = await prisma.orders.findUniqueOrThrow({ where: { id: assigned.body.data.order.id } });
      assert.equal(row.current_driver_id, driverId);
    });

    test("switch off does not block reviewing an existing PENDING request", async () => {
      const r = await submitRequest();
      await prisma.customers.update({ where: { id: customerId }, data: { order_requests_enabled: false } });
      try {
        assert.equal((await convert(r.id)).status, 201);
      } finally {
        await prisma.customers.update({ where: { id: customerId }, data: { order_requests_enabled: true } });
      }
    });
  });
});
