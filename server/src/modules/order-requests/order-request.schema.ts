import { z } from "zod";
import { ORDER_REQUEST_STATUSES } from "../customer-order-requests/customer-order-request.schema";

// ============================================================
// OR.4 — Customer Order Requests, Management side (requirements §57.4 / §57.6).
// Every endpoint requires orders.create. The convert body is validated with the
// existing OrderCreateFoundationSchema (see order-request.routes.ts) after the
// server has forced customerId from the request.
// ============================================================

export const ManagementOrderRequestIdParamSchema = z.object({
  id: z.string().uuid(),
});

export const ListManagementOrderRequestsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  status: z.enum(ORDER_REQUEST_STATUSES).optional(),
  // Request number, receiver name / phone, customer name / number.
  search: z.string().trim().min(1).max(200).optional(),
});

export type ListManagementOrderRequestsQuery = z.infer<typeof ListManagementOrderRequestsQuerySchema>;

export const RejectOrderRequestSchema = z.object({
  reason: z.string().trim().min(1, "A rejection reason is required").max(1000),
});

export type RejectOrderRequestInput = z.infer<typeof RejectOrderRequestSchema>;
