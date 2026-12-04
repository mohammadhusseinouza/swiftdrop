import { Prisma } from "../../generated/prisma/client";
import { prisma } from "../../db/prisma";
import { AppError } from "../../shared/errors/app-error";
import { createAuditLog } from "../../shared/audit/audit.service";
import { getCustomerProfileForUser } from "../auth/ownership.service";
import { loadActiveArea, randomAlphanumeric } from "../orders/order.service";
import type { CreateOrderRequestInput, ListOrderRequestsQuery } from "./customer-order-request.schema";
import type { CustomerOrderRequest, CustomerOrderRequestOptions } from "./customer-order-request.types";

// ============================================================
// Customer Order Requests — customer side (OR.3, requirements §57).
//
// SELF-SCOPED: every function receives the AUTHENTICATED user id (from
// req.actor) and resolves the customer with getCustomerProfileForUser. No code
// path reads a customer id from the request, so another customer's request is
// indistinguishable from a nonexistent one (404).
//
// A request is NOT an order: nothing here reads or writes `orders` except the
// converted order's public identifiers (number / tracking code) for the DTO.
// No financial, wallet, driver or company-finance row is ever touched.
// ============================================================

/** Anti-spam guard (requirements §57.3). Soft: checked before insert, no lock. */
export const MAX_PENDING_ORDER_REQUESTS_PER_CUSTOMER = 50;

const MAX_REQUEST_NUMBER_ATTEMPTS = 5;

export const ORDER_REQUEST_AUDIT_ENTITY_TYPE = "ORDER_REQUEST";
const AUDIT_ENTITY_TYPE = ORDER_REQUEST_AUDIT_ENTITY_TYPE;

// Exported for the Management side (order-requests module), which extends it.
export const orderRequestSelect = {
  id: true,
  request_number: true,
  status: true,
  receiver_name: true,
  receiver_phone: true,
  receiver_alt_phone: true,
  receiver_area_id: true,
  receiver_area: true,
  receiver_address: true,
  receiver_building_floor: true,
  receiver_map_link: true,
  receiver_instructions: true,
  description: true,
  package_count: true,
  package_notes: true,
  order_amount: true,
  parcel_intake_preference: true,
  customer_notes: true,
  rejection_reason: true,
  reviewed_at: true,
  cancelled_at: true,
  created_at: true,
  converted_order: { select: { id: true, order_number: true, tracking_code: true } },
} satisfies Prisma.customer_order_requestsSelect;

type OrderRequestRow = Prisma.customer_order_requestsGetPayload<{ select: typeof orderRequestSelect }>;

export function toCustomerOrderRequest(row: OrderRequestRow): CustomerOrderRequest {
  return {
    id: row.id,
    requestNumber: row.request_number,
    status: row.status,
    receiver: {
      name: row.receiver_name,
      phone: row.receiver_phone,
      altPhone: row.receiver_alt_phone,
      area: { id: row.receiver_area_id, name: row.receiver_area },
      address: row.receiver_address,
      buildingFloor: row.receiver_building_floor,
      mapLink: row.receiver_map_link,
      instructions: row.receiver_instructions,
    },
    package: {
      description: row.description,
      packageCount: row.package_count,
      packageNotes: row.package_notes,
    },
    orderAmount: row.order_amount.toString(),
    parcelIntakePreference: row.parcel_intake_preference,
    customerNotes: row.customer_notes,
    rejectionReason: row.status === "REJECTED" ? row.rejection_reason : null,
    submittedAt: row.created_at.toISOString(),
    reviewedAt: row.reviewed_at ? row.reviewed_at.toISOString() : null,
    cancelledAt: row.cancelled_at ? row.cancelled_at.toISOString() : null,
    convertedOrder: row.converted_order
      ? {
          id: row.converted_order.id,
          orderNumber: row.converted_order.order_number,
          trackingCode: row.converted_order.tracking_code,
        }
      : null,
  };
}

/** REQ-YYYYMMDD-XXXXXX — same style and alphabet as order numbers (not a sequence). */
function generateRequestNumber(): string {
  const utcDate = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  return `REQ-${utcDate}-${randomAlphanumeric(6)}`;
}

function isRequestNumberConflict(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") return false;
  const target = error.meta?.target;
  const fields = Array.isArray(target) ? target : typeof target === "string" ? [target] : [];
  return fields.some((field) => String(field).includes("request_number"));
}

async function loadSwitch(customerId: string): Promise<boolean> {
  const row = await prisma.customers.findUniqueOrThrow({
    where: { id: customerId },
    select: { order_requests_enabled: true },
  });
  return row.order_requests_enabled;
}

// ------------------------------------------------------------
// GET /customer/me/order-request-options
// ------------------------------------------------------------
export async function getOrderRequestOptions(userId: string): Promise<CustomerOrderRequestOptions> {
  const customer = await getCustomerProfileForUser(userId);
  const enabled = customer.isActive && (await loadSwitch(customer.id));
  if (!enabled) return { enabled: false, areas: [] };

  const areas = await prisma.areas.findMany({
    where: { is_active: true },
    select: { id: true, name: true },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
  return { enabled: true, areas };
}

// ------------------------------------------------------------
// GET /customer/me/order-requests
// ------------------------------------------------------------
export async function listCustomerOrderRequests(
  userId: string,
  query: ListOrderRequestsQuery
): Promise<{ items: CustomerOrderRequest[]; total: number }> {
  const customer = await getCustomerProfileForUser(userId);
  const where: Prisma.customer_order_requestsWhereInput = {
    customer_id: customer.id,
    ...(query.status ? { status: query.status } : {}),
  };

  // Two queries regardless of page size: the converted order's identifiers
  // come from a selected relation, never a per-row lookup.
  const [rows, total] = await Promise.all([
    prisma.customer_order_requests.findMany({
      where,
      select: orderRequestSelect,
      orderBy: [{ created_at: "desc" }, { id: "desc" }],
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    }),
    prisma.customer_order_requests.count({ where }),
  ]);
  return { items: rows.map(toCustomerOrderRequest), total };
}

// ------------------------------------------------------------
// GET /customer/me/order-requests/:id
// ------------------------------------------------------------
export async function getCustomerOrderRequest(userId: string, id: string): Promise<CustomerOrderRequest> {
  const customer = await getCustomerProfileForUser(userId);
  const row = await prisma.customer_order_requests.findFirst({
    where: { id, customer_id: customer.id },
    select: orderRequestSelect,
  });
  if (!row) {
    throw new AppError({ statusCode: 404, code: "NOT_FOUND", message: "Order request not found" });
  }
  return toCustomerOrderRequest(row);
}

// ------------------------------------------------------------
// POST /customer/me/order-requests
// ------------------------------------------------------------
export async function createCustomerOrderRequest(
  userId: string,
  input: CreateOrderRequestInput
): Promise<CustomerOrderRequest> {
  const customer = await getCustomerProfileForUser(userId);
  if (!customer.isActive || !(await loadSwitch(customer.id))) {
    throw new AppError({
      statusCode: 403,
      code: "FORBIDDEN",
      message: "Order requests are not available for this account",
      details: { reason: "ORDER_REQUESTS_DISABLED" },
    });
  }

  // Same rule as Create Order: the area must exist and be active; the name is
  // snapshotted from the loaded row, never from client text.
  const area = await loadActiveArea(input.receiverAreaId);

  const pending = await prisma.customer_order_requests.count({
    where: { customer_id: customer.id, status: "PENDING" },
  });
  if (pending >= MAX_PENDING_ORDER_REQUESTS_PER_CUSTOMER) {
    throw new AppError({
      statusCode: 409,
      code: "CONFLICT",
      message: `You can have at most ${MAX_PENDING_ORDER_REQUESTS_PER_CUSTOMER} requests waiting for review`,
      details: { reason: "ORDER_REQUEST_LIMIT_REACHED" },
    });
  }

  for (let attempt = 1; attempt <= MAX_REQUEST_NUMBER_ATTEMPTS; attempt++) {
    try {
      const row = await prisma.$transaction(async (tx) => {
        const created = await tx.customer_order_requests.create({
          data: {
            request_number: generateRequestNumber(),
            customer_id: customer.id,
            submitted_by_user_id: userId,
            receiver_name: input.receiverName,
            receiver_phone: input.receiverPhone,
            receiver_alt_phone: input.receiverAltPhone ?? null,
            receiver_area_id: area.id,
            receiver_area: area.name,
            receiver_address: input.receiverAddress,
            receiver_building_floor: input.receiverBuildingFloor ?? null,
            receiver_map_link: input.receiverMapLink ?? null,
            receiver_instructions: input.receiverInstructions ?? null,
            description: input.description,
            package_count: input.packageCount ?? 1,
            package_notes: input.packageNotes ?? null,
            order_amount: input.orderAmount,
            parcel_intake_preference: input.parcelIntakePreference,
            customer_notes: input.customerNotes ?? null,
          },
          select: orderRequestSelect,
        });
        await createAuditLog(tx, {
          actorUserId: userId,
          action: "ORDER_REQUEST_SUBMITTED",
          entityType: AUDIT_ENTITY_TYPE,
          entityId: created.id,
          newValues: {
            requestNumber: created.request_number,
            customerId: customer.id,
            orderAmount: created.order_amount.toString(),
            receiverAreaId: area.id,
            parcelIntakePreference: created.parcel_intake_preference,
          },
        });
        return created;
      });
      return toCustomerOrderRequest(row);
    } catch (error) {
      if (isRequestNumberConflict(error) && attempt < MAX_REQUEST_NUMBER_ATTEMPTS) continue;
      if (error instanceof AppError) throw error;
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        throw new AppError({ statusCode: 500, code: "INTERNAL_ERROR", message: "Failed to submit the order request" });
      }
      throw error;
    }
  }
  // Unreachable: the loop either returns or throws on its last attempt.
  throw new AppError({ statusCode: 500, code: "INTERNAL_ERROR", message: "Failed to submit the order request" });
}

// ------------------------------------------------------------
// POST /customer/me/order-requests/:id/cancel
//
// Allowed while PENDING only, by the owning customer — also when the switch
// is off or the customer is inactive (requirements §57.1). Conditional update:
// a concurrent conversion / rejection / cancel makes it match 0 rows -> 409.
// ------------------------------------------------------------
export async function cancelCustomerOrderRequest(userId: string, id: string): Promise<CustomerOrderRequest> {
  const customer = await getCustomerProfileForUser(userId);

  const row = await prisma.$transaction(async (tx) => {
    const now = new Date();
    const updated = await tx.customer_order_requests.updateMany({
      where: { id, customer_id: customer.id, status: "PENDING" },
      data: { status: "CANCELLED", cancelled_at: now, updated_at: now },
    });
    if (updated.count !== 1) {
      const exists = await tx.customer_order_requests.findFirst({
        where: { id, customer_id: customer.id },
        select: { id: true },
      });
      if (!exists) {
        throw new AppError({ statusCode: 404, code: "NOT_FOUND", message: "Order request not found" });
      }
      throw new AppError({
        statusCode: 409,
        code: "CONFLICT",
        message: "Only a request that is still waiting for review can be cancelled",
        details: { reason: "ORDER_REQUEST_NOT_PENDING" },
      });
    }
    await createAuditLog(tx, {
      actorUserId: userId,
      action: "ORDER_REQUEST_CANCELLED",
      entityType: AUDIT_ENTITY_TYPE,
      entityId: id,
      previousValues: { status: "PENDING" },
      newValues: { status: "CANCELLED" },
    });
    return tx.customer_order_requests.findUniqueOrThrow({ where: { id }, select: orderRequestSelect });
  });
  return toCustomerOrderRequest(row);
}
