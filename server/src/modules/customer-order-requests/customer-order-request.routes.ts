import { Router } from "express";
import { authenticate } from "../../middleware/authenticate";
import { authorize } from "../../middleware/authorize";
import { requirePortal } from "../../middleware/require-portal";
import { validate } from "../../middleware/validate";
import {
  CreateOrderRequestSchema,
  ListOrderRequestsQuerySchema,
  OrderRequestIdParamSchema,
} from "./customer-order-request.schema";
import {
  cancelCustomerOrderRequestController,
  createCustomerOrderRequestController,
  getCustomerOrderRequestController,
  getOrderRequestOptionsController,
  listCustomerOrderRequestsController,
} from "./customer-order-request.controller";

// ============================================================
// OR.3 — Customer Order Requests, customer side (requirements §57).
//
// Mounted at /api/v1/customer/me (same own-scope namespace as the other
// Customer Portal routes).
//
// GUARD ORDER: authenticate -> requirePortal("customer") ->
// authorize("customer.order_requests.manage_own") -> validate -> controller.
// requirePortal rejects Management / Driver roles with a clean 403 before any
// customer lookup. ADMIN holds the permission (it holds every permission) but
// can never pass requirePortal("customer").
// ============================================================
export const customerOrderRequestRouter = Router();

const guards = [authenticate, requirePortal("customer"), authorize("customer.order_requests.manage_own")];

customerOrderRequestRouter.get("/order-request-options", ...guards, getOrderRequestOptionsController);

customerOrderRequestRouter.get(
  "/order-requests",
  ...guards,
  validate({ query: ListOrderRequestsQuerySchema }),
  listCustomerOrderRequestsController
);

customerOrderRequestRouter.post(
  "/order-requests",
  ...guards,
  validate({ body: CreateOrderRequestSchema }),
  createCustomerOrderRequestController
);

customerOrderRequestRouter.get(
  "/order-requests/:id",
  ...guards,
  validate({ params: OrderRequestIdParamSchema }),
  getCustomerOrderRequestController
);

customerOrderRequestRouter.post(
  "/order-requests/:id/cancel",
  ...guards,
  validate({ params: OrderRequestIdParamSchema }),
  cancelCustomerOrderRequestController
);
