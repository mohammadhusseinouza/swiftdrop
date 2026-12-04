import { Prisma } from "../../generated/prisma/client";
import { prisma } from "../../db/prisma";
import { AppError } from "../../shared/errors/app-error";
import { createAuditLog } from "../../shared/audit/audit.service";
import {
  ORDER_REQUEST_AUDIT_ENTITY_TYPE,
  orderRequestSelect,
  toCustomerOrderRequest,
} from "../customer-order-requests/customer-order-request.service";
import { createOrder } from "../orders/order.service";
import type { OrderCreateFoundationInput } from "../orders/order-create.schema";
import type { ListManagementOrderRequestsQuery, RejectOrderRequestInput } from "./order-request.schema";
import type { ConvertOrderRequestResult, ManagementOrderRequest } from "./order-request.types";

// ============================================================
// OR.4 — Customer Order Requests, Management side (requirements §57.4 / §57.6).
//
// CONVERSION is the only path from a request to an order, and it goes through
// the existing createOrder (every order rule applies unchanged). The request's
// PENDING -> CONVERTED change runs INSIDE createOrder's transaction through the
// onCreatedTx hook, as a conditional update:
//   * two conversions racing for one request: the second's update waits on the
//     first's row lock, then matches 0 rows -> 409 -> its order rolls back;
//   * converting a request that is no longer PENDING -> 409, nothing created;
//   * the UNIQUE converted_order_id is a backstop, also mapped to 409.
// The request's customer-entered columns are never modified.
// ============================================================

const managementSelect = {
  ...orderRequestSelect,
  customers: {
    select: { id: true, customer_number: true, name: true, is_active: true, order_requests_enabled: true },
  },
  reviewed_by: { select: { id: true, first_name: true, last_name: true } },
} satisfies Prisma.customer_order_requestsSelect;

type ManagementRow = Prisma.customer_order_requestsGetPayload<{ select: typeof managementSelect }>;

function toManagementOrderRequest(row: ManagementRow): ManagementOrderRequest {
  return {
    ...toCustomerOrderRequest(row),
    customer: {
      id: row.customers.id,
      customerNumber: row.customers.customer_number,
      name: row.customers.name,
      isActive: row.customers.is_active,
      orderRequestsEnabled: row.customers.order_requests_enabled,
    },
    reviewedBy: row.reviewed_by
      ? { id: row.reviewed_by.id, name: `${row.reviewed_by.first_name} ${row.reviewed_by.last_name}`.trim() }
      : null,
  };
}

const notFound = () => new AppError({ statusCode: 404, code: "NOT_FOUND", message: "Order request not found" });
const notPending = () =>
  new AppError({
    statusCode: 409,
    code: "CONFLICT",
    message: "This request has already been handled",
    details: { reason: "ORDER_REQUEST_NOT_PENDING" },
  });

// ------------------------------------------------------------
// GET /order-requests
// ------------------------------------------------------------
export async function listOrderRequests(
  query: ListManagementOrderRequestsQuery
): Promise<{ items: ManagementOrderRequest[]; total: number }> {
  const where: Prisma.customer_order_requestsWhereInput = {
    ...(query.status ? { status: query.status } : {}),
    ...(query.search
      ? {
          OR: [
            { request_number: { contains: query.search, mode: "insensitive" } },
            { receiver_name: { contains: query.search, mode: "insensitive" } },
            { receiver_phone: { contains: query.search, mode: "insensitive" } },
            { customers: { name: { contains: query.search, mode: "insensitive" } } },
            { customers: { customer_number: { contains: query.search, mode: "insensitive" } } },
          ],
        }
      : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.customer_order_requests.findMany({
      where,
      select: managementSelect,
      // Oldest first: a review queue is worked in submission order.
      orderBy: [{ created_at: "asc" }, { id: "asc" }],
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    }),
    prisma.customer_order_requests.count({ where }),
  ]);
  return { items: rows.map(toManagementOrderRequest), total };
}

// ------------------------------------------------------------
// GET /order-requests/pending-count (navigation badge)
// ------------------------------------------------------------
export async function countPendingOrderRequests(): Promise<{ pending: number }> {
  return { pending: await prisma.customer_order_requests.count({ where: { status: "PENDING" } }) };
}

// ------------------------------------------------------------
// GET /order-requests/:id
// ------------------------------------------------------------
export async function getOrderRequest(id: string): Promise<ManagementOrderRequest> {
  const row = await prisma.customer_order_requests.findUnique({ where: { id }, select: managementSelect });
  if (!row) throw notFound();
  return toManagementOrderRequest(row);
}

/** The request's customer, used to force customerId on the convert body. */
export async function getOrderRequestCustomerId(id: string): Promise<string> {
  const row = await prisma.customer_order_requests.findUnique({ where: { id }, select: { customer_id: true } });
  if (!row) throw notFound();
  return row.customer_id;
}

/** For Order Detail: the request this order was converted from, if any. */
export async function getOrderSourceRequest(orderId: string): Promise<{ id: string; requestNumber: string } | null> {
  const row = await prisma.customer_order_requests.findUnique({
    where: { converted_order_id: orderId },
    select: { id: true, request_number: true },
  });
  return row ? { id: row.id, requestNumber: row.request_number } : null;
}

// ------------------------------------------------------------
// POST /order-requests/:id/reject
// ------------------------------------------------------------
export async function rejectOrderRequest(
  id: string,
  input: RejectOrderRequestInput,
  actorUserId: string
): Promise<ManagementOrderRequest> {
  const row = await prisma.$transaction(async (tx) => {
    const now = new Date();
    const updated = await tx.customer_order_requests.updateMany({
      where: { id, status: "PENDING" },
      data: { status: "REJECTED", rejection_reason: input.reason, reviewed_by_id: actorUserId, reviewed_at: now, updated_at: now },
    });
    if (updated.count !== 1) {
      const exists = await tx.customer_order_requests.findUnique({ where: { id }, select: { id: true } });
      throw exists ? notPending() : notFound();
    }
    await createAuditLog(tx, {
      actorUserId,
      action: "ORDER_REQUEST_REJECTED",
      entityType: ORDER_REQUEST_AUDIT_ENTITY_TYPE,
      entityId: id,
      previousValues: { status: "PENDING" },
      newValues: { status: "REJECTED", rejectionReason: input.reason },
    });
    return tx.customer_order_requests.findUniqueOrThrow({ where: { id }, select: managementSelect });
  });
  return toManagementOrderRequest(row);
}

// ------------------------------------------------------------
// POST /order-requests/:id/convert
//
// `input` is a full Create Order body whose customerId the route has already
// forced to the request's customer. orders.assign (when a driver is set) is
// checked by the controller with the same function POST /orders uses.
// ------------------------------------------------------------
export async function convertOrderRequest(
  id: string,
  input: OrderCreateFoundationInput,
  actorUserId: string
): Promise<ConvertOrderRequestResult> {
  // Early, friendly refusal; the authoritative check is the conditional update
  // inside the transaction below.
  const current = await prisma.customer_order_requests.findUnique({
    where: { id },
    select: { status: true, customer_id: true, order_amount: true },
  });
  if (!current) throw notFound();
  if (current.status !== "PENDING") throw notPending();
  if (input.customerId !== current.customer_id) {
    // Defence in depth: the route forces it; never convert into another customer.
    throw new AppError({ statusCode: 400, code: "VALIDATION_ERROR", message: "The order must belong to the request's customer" });
  }

  const order = await createOrder(input, actorUserId, {
    onCreatedTx: async (tx, createdOrder) => {
      const now = new Date();
      let updated: Prisma.BatchPayload;
      try {
        updated = await tx.customer_order_requests.updateMany({
          where: { id, status: "PENDING" },
          data: {
            status: "CONVERTED",
            converted_order_id: createdOrder.id,
            reviewed_by_id: actorUserId,
            reviewed_at: now,
            updated_at: now,
          },
        });
      } catch (error) {
        // UNIQUE converted_order_id backstop -> the same 409, never a 500.
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw notPending();
        throw error;
      }
      if (updated.count !== 1) throw notPending();

      await createAuditLog(tx, {
        actorUserId,
        action: "ORDER_REQUEST_CONVERTED",
        entityType: ORDER_REQUEST_AUDIT_ENTITY_TYPE,
        entityId: id,
        previousValues: { status: "PENDING" },
        newValues: { status: "CONVERTED", orderId: createdOrder.id, orderNumber: createdOrder.orderNumber },
        metadata: {
          requestOrderAmount: current.order_amount.toString(),
          orderAmount: input.orderAmount.toString(),
        },
      });
    },
  });

  return { request: await getOrderRequest(id), order };
}
