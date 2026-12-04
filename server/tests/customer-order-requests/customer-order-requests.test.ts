import "../helpers/setup";
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import type { Express } from "express";
import { createApp } from "../../src/app";
import { prisma } from "../../src/db/prisma";
import { MAX_PENDING_ORDER_REQUESTS_PER_CUSTOMER } from "../../src/modules/customer-order-requests/customer-order-request.service";
import {
  cleanupTestArea,
  cleanupTestCustomerRecord,
  cleanupTestUser,
  createTestArea,
  createTestUser,
  loginTestUser,
  seedCustomerRecord,
  type TestUser,
} from "../helpers/fixtures";

// ============================================================
// OR.3 — Customer Order Requests, customer side (requirements §57).
//   * access switch on PATCH /customers/:id (customers.update, audited)
//   * /customer/me/order-request-options, /order-requests (list, detail,
//     submit, cancel) — self-scoped, customer-safe DTO
// ============================================================

const BASE = "/api/v1/customer/me";
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

const DTO_KEYS = [
  "cancelledAt",
  "convertedOrder",
  "customerNotes",
  "id",
  "orderAmount",
  "package",
  "parcelIntakePreference",
  "receiver",
  "rejectionReason",
  "requestNumber",
  "reviewedAt",
  "status",
  "submittedAt",
].sort();

describe("Customer Order Requests — customer side (OR.3)", () => {
  let app: Express;
  let admin: TestUser;
  let dispatcher: TestUser;
  let finance: TestUser;
  let driverUser: TestUser;
  let customerAUser: TestUser;
  let customerBUser: TestUser;
  let inactiveCustomerUser: TestUser;
  let noProfileUser: TestUser;
  const tokens: Record<string, string> = {};
  let area: { id: string; name: string };
  let inactiveArea: { id: string; name: string };
  let customerAId: string;
  let customerBId: string;
  let inactiveCustomerId: string;

  const validBody = () => ({
    receiverName: "Rana Haddad",
    receiverPhone: "03 123 456",
    receiverAltPhone: "+961 71 000 000",
    receiverAreaId: area.id,
    receiverAddress: "Hamra Street, Bldg 12",
    receiverBuildingFloor: "3rd floor",
    receiverInstructions: "Call before arriving",
    description: "Two books",
    packageCount: 2,
    orderAmount: "125.50",
    parcelIntakePreference: "DRIVER_COLLECTION",
    customerNotes: "Fragile",
  });

  const submit = (token: string, body: Record<string, unknown> = validBody()) =>
    request(app).post(`${BASE}/order-requests`).set(auth(token)).send(body);

  const setSwitch = (customerId: string, enabled: boolean) =>
    prisma.customers.update({ where: { id: customerId }, data: { order_requests_enabled: enabled } });

  before(async () => {
    app = createApp();
    admin = await createTestUser("ADMIN");
    dispatcher = await createTestUser("DISPATCHER");
    finance = await createTestUser("FINANCE");
    driverUser = await createTestUser("DRIVER");
    customerAUser = await createTestUser("CUSTOMER");
    customerBUser = await createTestUser("CUSTOMER");
    inactiveCustomerUser = await createTestUser("CUSTOMER");
    noProfileUser = await createTestUser("CUSTOMER");

    const users = { admin, dispatcher, finance, driverUser, customerAUser, customerBUser, inactiveCustomerUser, noProfileUser };
    for (const [key, u] of Object.entries(users)) {
      const login = await loginTestUser(app, u.email, u.password);
      tokens[key] = login.accessToken as string;
      assert.ok(tokens[key], `missing token: ${key}`);
    }

    area = await createTestArea();
    inactiveArea = await createTestArea();
    await prisma.areas.update({ where: { id: inactiveArea.id }, data: { is_active: false } });

    customerAId = await seedCustomerRecord(admin.id, { name: "OR3 Customer A", portalUserId: customerAUser.id });
    customerBId = await seedCustomerRecord(admin.id, { name: "OR3 Customer B", portalUserId: customerBUser.id });
    inactiveCustomerId = await seedCustomerRecord(admin.id, {
      name: "OR3 Inactive Customer",
      portalUserId: inactiveCustomerUser.id,
      isActive: false,
    });
  });

  after(async () => {
    for (const id of [customerAId, customerBId, inactiveCustomerId]) {
      await prisma.audit_logs.deleteMany({ where: { entity_type: "CUSTOMER", entity_id: id } });
      await cleanupTestCustomerRecord(id);
    }
    for (const id of [area.id, inactiveArea.id]) await cleanupTestArea(id);
    for (const u of [dispatcher, finance, driverUser, customerAUser, customerBUser, inactiveCustomerUser, noProfileUser]) {
      await cleanupTestUser(u.id);
    }
    await cleanupTestUser(admin.id);
  });

  // ===========================================================
  // Access switch (requirements §57.1)
  // ===========================================================
  describe("access switch", () => {
    test("off by default; customer DTO exposes orderRequestsEnabled", async () => {
      const res = await request(app).get(`/api/v1/customers/${customerAId}`).set(auth(tokens.admin));
      assert.equal(res.status, 200);
      assert.equal(res.body.data.orderRequestsEnabled, false);
    });

    test("customers.update holder enables it -> dedicated audit row only", async () => {
      const res = await request(app)
        .patch(`/api/v1/customers/${customerAId}`)
        .set(auth(tokens.dispatcher))
        .send({ orderRequestsEnabled: true });
      assert.equal(res.status, 200, JSON.stringify(res.body));
      assert.equal(res.body.data.orderRequestsEnabled, true);

      const rows = await prisma.audit_logs.findMany({
        where: { entity_type: "CUSTOMER", entity_id: customerAId },
        orderBy: { created_at: "asc" },
      });
      assert.deepEqual(rows.map((r) => r.action), ["CUSTOMER_ORDER_REQUESTS_ENABLED"]);
      assert.deepEqual(rows[0].previous_values, { orderRequestsEnabled: false });
      assert.deepEqual(rows[0].new_values, { orderRequestsEnabled: true });
      assert.equal(rows[0].actor_user_id, dispatcher.id);
    });

    test("combined with another field -> CUSTOMER_UPDATED plus the dedicated row", async () => {
      await prisma.audit_logs.deleteMany({ where: { entity_type: "CUSTOMER", entity_id: customerBId } });
      const res = await request(app)
        .patch(`/api/v1/customers/${customerBId}`)
        .set(auth(tokens.admin))
        .send({ orderRequestsEnabled: true, notes: "OR3 note" });
      assert.equal(res.status, 200, JSON.stringify(res.body));
      const actions = (
        await prisma.audit_logs.findMany({ where: { entity_type: "CUSTOMER", entity_id: customerBId } })
      ).map((r) => r.action).sort();
      assert.deepEqual(actions, ["CUSTOMER_ORDER_REQUESTS_ENABLED", "CUSTOMER_UPDATED"]);
    });

    test("without customers.update (FINANCE) -> 403, nothing changes", async () => {
      const res = await request(app)
        .patch(`/api/v1/customers/${customerAId}`)
        .set(auth(tokens.finance))
        .send({ orderRequestsEnabled: false });
      assert.equal(res.status, 403);
      const row = await prisma.customers.findUniqueOrThrow({ where: { id: customerAId } });
      assert.equal(row.order_requests_enabled, true);
    });

    test("a non-boolean value -> 400", async () => {
      const res = await request(app)
        .patch(`/api/v1/customers/${customerAId}`)
        .set(auth(tokens.admin))
        .send({ orderRequestsEnabled: "yes" });
      assert.equal(res.status, 400);
    });
  });

  // ===========================================================
  // Portal authorization
  // ===========================================================
  describe("authorization", () => {
    test("Management / Driver roles -> 403; unauthenticated -> 401", async () => {
      for (const key of ["admin", "dispatcher", "finance", "driverUser"]) {
        const list = await request(app).get(`${BASE}/order-requests`).set(auth(tokens[key]));
        assert.equal(list.status, 403, `${key} list`);
        const post = await submit(tokens[key]);
        assert.equal(post.status, 403, `${key} submit`);
      }
      assert.equal((await request(app).get(`${BASE}/order-requests`)).status, 401);
      assert.equal((await request(app).get(`${BASE}/order-request-options`)).status, 401);
    });

    test("CUSTOMER role without a customers row -> 403", async () => {
      const res = await request(app).get(`${BASE}/order-requests`).set(auth(tokens.noProfileUser));
      assert.equal(res.status, 403);
    });

    test("non-UUID id -> 400", async () => {
      const res = await request(app).get(`${BASE}/order-requests/not-a-uuid`).set(auth(tokens.customerAUser));
      assert.equal(res.status, 400);
    });
  });

  // ===========================================================
  // Options
  // ===========================================================
  describe("options", () => {
    test("enabled customer -> active areas only", async () => {
      const res = await request(app).get(`${BASE}/order-request-options`).set(auth(tokens.customerAUser));
      assert.equal(res.status, 200);
      assert.equal(res.body.data.enabled, true);
      const ids = res.body.data.areas.map((a: { id: string }) => a.id);
      assert.ok(ids.includes(area.id));
      assert.ok(!ids.includes(inactiveArea.id));
      assert.deepEqual(Object.keys(res.body.data.areas[0]).sort(), ["id", "name"]);
    });

    test("switch off, or inactive customer -> enabled false, no areas", async () => {
      await setSwitch(inactiveCustomerId, true);
      const inactive = await request(app).get(`${BASE}/order-request-options`).set(auth(tokens.inactiveCustomerUser));
      assert.deepEqual(inactive.body.data, { enabled: false, areas: [] });

      await setSwitch(customerBId, false);
      const off = await request(app).get(`${BASE}/order-request-options`).set(auth(tokens.customerBUser));
      assert.deepEqual(off.body.data, { enabled: false, areas: [] });
      await setSwitch(customerBId, true);
    });
  });

  // ===========================================================
  // Submit
  // ===========================================================
  describe("submit", () => {
    test("valid request -> 201 PENDING, original values, server-derived area name; no order created", async () => {
      const ordersBefore = await prisma.orders.count({ where: { customer_id: customerAId } });
      const res = await submit(tokens.customerAUser, {
        ...validBody(),
        // Unrecognized / forbidden fields are ignored, never trusted.
        customerId: customerBId,
        deliveryFee: "5.00",
        status: "CONVERTED",
        receiverArea: "Spoofed Area",
      });
      assert.equal(res.status, 201, JSON.stringify(res.body));
      const d = res.body.data;
      assert.match(d.requestNumber, /^REQ-\d{8}-[A-Z0-9]{6}$/);
      assert.equal(d.status, "PENDING");
      assert.equal(d.orderAmount, "125.5");
      assert.deepEqual(d.receiver.area, { id: area.id, name: area.name });
      assert.equal(d.receiver.phone, "03 123 456");
      assert.equal(d.package.packageCount, 2);
      assert.equal(d.parcelIntakePreference, "DRIVER_COLLECTION");
      assert.equal(d.convertedOrder, null);
      assert.equal(d.rejectionReason, null);
      assert.deepEqual(Object.keys(d).sort(), DTO_KEYS);

      const row = await prisma.customer_order_requests.findUniqueOrThrow({ where: { id: d.id } });
      assert.equal(row.customer_id, customerAId);
      assert.equal(row.submitted_by_user_id, customerAUser.id);
      assert.equal(await prisma.orders.count({ where: { customer_id: customerAId } }), ordersBefore);

      const audit = await prisma.audit_logs.findMany({ where: { entity_type: "ORDER_REQUEST", entity_id: d.id } });
      assert.deepEqual(audit.map((a) => a.action), ["ORDER_REQUEST_SUBMITTED"]);
      assert.equal(audit[0].actor_user_id, customerAUser.id);
    });

    test("package count defaults to 1; optional fields may be omitted", async () => {
      const res = await submit(tokens.customerAUser, {
        receiverName: "Minimal",
        receiverPhone: "70 111 222",
        receiverAreaId: area.id,
        receiverAddress: "Somewhere",
        description: "Box",
        orderAmount: 0,
        parcelIntakePreference: "ALREADY_AT_COMPANY",
      });
      assert.equal(res.status, 201, JSON.stringify(res.body));
      assert.equal(res.body.data.package.packageCount, 1);
      assert.equal(res.body.data.orderAmount, "0");
      assert.equal(res.body.data.receiver.altPhone, null);
    });

    test("invalid input -> 400", async () => {
      const cases: Array<[string, Record<string, unknown>]> = [
        ["letters in phone", { receiverPhone: "call me" }],
        ["negative amount", { orderAmount: "-1" }],
        ["three decimals", { orderAmount: "1.005" }],
        ["missing preference", { parcelIntakePreference: undefined }],
        ["unknown preference", { parcelIntakePreference: "TELEPORT" }],
        ["zero packages", { packageCount: 0 }],
        ["blank description", { description: "   " }],
        ["non-uuid area", { receiverAreaId: "x" }],
      ];
      for (const [label, patch] of cases) {
        const res = await submit(tokens.customerAUser, { ...validBody(), ...patch });
        assert.equal(res.status, 400, label);
      }
    });

    test("inactive or unknown area -> 400", async () => {
      assert.equal((await submit(tokens.customerAUser, { ...validBody(), receiverAreaId: inactiveArea.id })).status, 400);
      assert.equal(
        (await submit(tokens.customerAUser, { ...validBody(), receiverAreaId: "00000000-0000-4000-8000-000000000000" })).status,
        400
      );
    });

    test("switch off -> 403 ORDER_REQUESTS_DISABLED; inactive customer -> 403", async () => {
      await setSwitch(customerBId, false);
      const off = await submit(tokens.customerBUser);
      assert.equal(off.status, 403);
      assert.equal(off.body.error.details.reason, "ORDER_REQUESTS_DISABLED");
      await setSwitch(customerBId, true);

      const inactive = await submit(tokens.inactiveCustomerUser);
      assert.equal(inactive.status, 403);
      assert.equal(inactive.body.error.details.reason, "ORDER_REQUESTS_DISABLED");
    });

    test(`pending cap: ${MAX_PENDING_ORDER_REQUESTS_PER_CUSTOMER} PENDING -> 409; cancelled ones do not count`, async () => {
      const existing = await prisma.customer_order_requests.count({ where: { customer_id: customerBId, status: "PENDING" } });
      const missing = MAX_PENDING_ORDER_REQUESTS_PER_CUSTOMER - existing;
      const base = {
        customer_id: customerBId,
        submitted_by_user_id: customerBUser.id,
        receiver_name: "Cap",
        receiver_phone: "70 000 000",
        receiver_area_id: area.id,
        receiver_area: area.name,
        receiver_address: "Cap street",
        description: "Cap box",
        order_amount: "1.00",
        parcel_intake_preference: "ALREADY_AT_COMPANY" as const,
      };
      await prisma.customer_order_requests.createMany({
        data: Array.from({ length: missing }, (_, i) => ({ ...base, request_number: `REQ-CAP-${customerBId.slice(0, 8)}-${i}` })),
      });
      const blocked = await submit(tokens.customerBUser);
      assert.equal(blocked.status, 409);
      assert.equal(blocked.body.error.details.reason, "ORDER_REQUEST_LIMIT_REACHED");

      const one = await prisma.customer_order_requests.findFirstOrThrow({ where: { customer_id: customerBId, status: "PENDING" } });
      await prisma.customer_order_requests.update({ where: { id: one.id }, data: { status: "CANCELLED", cancelled_at: new Date() } });
      assert.equal((await submit(tokens.customerBUser)).status, 201);

      await prisma.customer_order_requests.deleteMany({ where: { customer_id: customerBId } });
    });
  });

  // ===========================================================
  // Read + isolation
  // ===========================================================
  describe("read + isolation", () => {
    test("list is own-only, newest first, paginated; status filter works", async () => {
      const mine = await submit(tokens.customerBUser);
      assert.equal(mine.status, 201);

      const listA = await request(app).get(`${BASE}/order-requests?limit=100`).set(auth(tokens.customerAUser));
      assert.equal(listA.status, 200);
      assert.ok(listA.body.data.length >= 2);
      assert.ok(listA.body.data.every((r: { id: string }) => r.id !== mine.body.data.id));
      const times = listA.body.data.map((r: { submittedAt: string }) => r.submittedAt);
      assert.deepEqual([...times].sort().reverse(), times);
      assert.equal(listA.body.meta.total, listA.body.data.length);

      const paged = await request(app).get(`${BASE}/order-requests?limit=1&page=1`).set(auth(tokens.customerAUser));
      assert.equal(paged.body.data.length, 1);
      assert.equal(paged.body.meta.totalPages, listA.body.meta.total);

      const cancelledOnly = await request(app).get(`${BASE}/order-requests?status=CANCELLED`).set(auth(tokens.customerAUser));
      assert.equal(cancelledOnly.status, 200);
      assert.ok(cancelledOnly.body.data.every((r: { status: string }) => r.status === "CANCELLED"));
      assert.equal((await request(app).get(`${BASE}/order-requests?status=bogus`).set(auth(tokens.customerAUser))).status, 400);
    });

    test("another customer's request -> 404 for detail and cancel, same as nonexistent", async () => {
      const bRequest = await prisma.customer_order_requests.findFirstOrThrow({ where: { customer_id: customerBId } });
      const detail = await request(app).get(`${BASE}/order-requests/${bRequest.id}`).set(auth(tokens.customerAUser));
      const cancel = await request(app).post(`${BASE}/order-requests/${bRequest.id}/cancel`).set(auth(tokens.customerAUser));
      const missing = await request(app)
        .get(`${BASE}/order-requests/00000000-0000-4000-8000-000000000000`)
        .set(auth(tokens.customerAUser));
      assert.equal(detail.status, 404);
      assert.equal(cancel.status, 404);
      assert.equal(missing.status, 404);
      assert.deepEqual(detail.body, missing.body);
      const after = await prisma.customer_order_requests.findUniqueOrThrow({ where: { id: bRequest.id } });
      assert.equal(after.status, "PENDING");
    });

    test("rejection reason is shown only for REJECTED; no reviewer identity anywhere", async () => {
      const res = await submit(tokens.customerAUser);
      await prisma.customer_order_requests.update({
        where: { id: res.body.data.id },
        data: { status: "REJECTED", rejection_reason: "Area not served", reviewed_by_id: admin.id, reviewed_at: new Date() },
      });
      const detail = await request(app).get(`${BASE}/order-requests/${res.body.data.id}`).set(auth(tokens.customerAUser));
      assert.equal(detail.body.data.status, "REJECTED");
      assert.equal(detail.body.data.rejectionReason, "Area not served");
      assert.ok(detail.body.data.reviewedAt);
      const text = JSON.stringify(detail.body);
      assert.ok(!text.includes(admin.id));
      assert.ok(!text.includes(customerAUser.id));
      assert.deepEqual(Object.keys(detail.body.data).sort(), DTO_KEYS);
    });
  });

  // ===========================================================
  // Cancel
  // ===========================================================
  describe("cancel", () => {
    test("pending -> CANCELLED with audit; second cancel -> 409 NOT_PENDING", async () => {
      const created = await submit(tokens.customerAUser);
      const id = created.body.data.id;
      const first = await request(app).post(`${BASE}/order-requests/${id}/cancel`).set(auth(tokens.customerAUser));
      assert.equal(first.status, 200, JSON.stringify(first.body));
      assert.equal(first.body.data.status, "CANCELLED");
      assert.ok(first.body.data.cancelledAt);

      const second = await request(app).post(`${BASE}/order-requests/${id}/cancel`).set(auth(tokens.customerAUser));
      assert.equal(second.status, 409);
      assert.equal(second.body.error.details.reason, "ORDER_REQUEST_NOT_PENDING");

      const actions = (await prisma.audit_logs.findMany({ where: { entity_type: "ORDER_REQUEST", entity_id: id } }))
        .map((a) => a.action)
        .sort();
      assert.deepEqual(actions, ["ORDER_REQUEST_CANCELLED", "ORDER_REQUEST_SUBMITTED"]);
    });

    test("concurrent cancels -> exactly one succeeds", async () => {
      const created = await submit(tokens.customerAUser);
      const id = created.body.data.id;
      const results = await Promise.all(
        [1, 2, 3].map(() => request(app).post(`${BASE}/order-requests/${id}/cancel`).set(auth(tokens.customerAUser)))
      );
      assert.deepEqual(results.map((r) => r.status).sort(), [200, 409, 409]);
      const audits = await prisma.audit_logs.count({ where: { entity_type: "ORDER_REQUEST", entity_id: id, action: "ORDER_REQUEST_CANCELLED" } });
      assert.equal(audits, 1);
    });

    test("switch off: no new submissions, but existing requests stay readable and cancellable", async () => {
      const created = await submit(tokens.customerAUser);
      await setSwitch(customerAId, false);
      try {
        assert.equal((await submit(tokens.customerAUser)).status, 403);
        const list = await request(app).get(`${BASE}/order-requests`).set(auth(tokens.customerAUser));
        assert.equal(list.status, 200);
        const cancel = await request(app)
          .post(`${BASE}/order-requests/${created.body.data.id}/cancel`)
          .set(auth(tokens.customerAUser));
        assert.equal(cancel.status, 200);
      } finally {
        await setSwitch(customerAId, true);
      }
    });
  });
});
