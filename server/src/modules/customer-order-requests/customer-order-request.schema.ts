import { z } from "zod";
import { moneySchema } from "../orders/order-financial.schema";
import { receiverPhoneSchema } from "../../shared/phone/phone-format";

// ============================================================
// Customer Order Requests — customer side (OR.3, requirements §57).
//
// The customer is NEVER taken from the request: there is no customerId field
// here, and Zod's default "strip unknown keys" drops one if a client sends it.
// The service resolves the customer from the authenticated user only.
//
// The customer enters only what §57.2 allows: receiver, package, order amount,
// pickup preference and notes. Order type, delivery fee, payment type/methods,
// prepaid amounts and drivers are set by an employee at conversion (OR.4) and
// are not recognized fields here.
//
// Field limits mirror the matching orders.* / customer_order_requests columns;
// receiver phones follow the shared receiver phone format (requirements §56.4).
// ============================================================

export const ORDER_REQUEST_STATUSES = ["PENDING", "CONVERTED", "REJECTED", "CANCELLED"] as const;

export const OrderRequestIdParamSchema = z.object({
  id: z.string().uuid(),
});

export const CreateOrderRequestSchema = z.object({
  receiverName: z.string().trim().min(1, "Receiver name is required").max(200),
  receiverPhone: receiverPhoneSchema("Receiver phone is required"),
  receiverAltPhone: receiverPhoneSchema().optional(),
  receiverAreaId: z.string().uuid("Receiver area is required"),
  receiverAddress: z.string().trim().min(1, "Receiver address is required").max(500),
  receiverBuildingFloor: z.string().trim().min(1).max(200).optional(),
  receiverMapLink: z.string().trim().min(1).max(1000).optional(),
  receiverInstructions: z.string().trim().min(1).optional(),

  description: z.string().trim().min(1, "Description is required"),
  packageCount: z.number().int().min(1).optional(),
  packageNotes: z.string().trim().min(1).optional(),

  // Same parsing as Create Order: non-negative, at most 2 decimals, Decimal.
  orderAmount: moneySchema,

  // A preference only — the employee decides the order's intake method.
  parcelIntakePreference: z.enum(["ALREADY_AT_COMPANY", "DRIVER_COLLECTION"]),

  customerNotes: z.string().trim().min(1).optional(),
});

export type CreateOrderRequestInput = z.infer<typeof CreateOrderRequestSchema>;

// page / limit follow the repository convention (default 20, max 100).
export const ListOrderRequestsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  status: z.enum(ORDER_REQUEST_STATUSES).optional(),
});

export type ListOrderRequestsQuery = z.infer<typeof ListOrderRequestsQuerySchema>;
