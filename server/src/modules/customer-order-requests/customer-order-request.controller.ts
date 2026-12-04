import { RequestHandler } from "express";
import { AppError } from "../../shared/errors/app-error";
import type { AuthenticatedActor } from "../../middleware/authenticate";
import type { ApiListResponse, ApiSuccessResponse } from "../../shared/types/api-response";
import {
  cancelCustomerOrderRequest,
  createCustomerOrderRequest,
  getCustomerOrderRequest,
  getOrderRequestOptions,
  listCustomerOrderRequests,
} from "./customer-order-request.service";
import type { CreateOrderRequestInput, ListOrderRequestsQuery } from "./customer-order-request.schema";
import type { CustomerOrderRequest, CustomerOrderRequestOptions } from "./customer-order-request.types";

// Thin controllers. TRUSTED IDENTITY: the customer is always resolved from
// req.actor.userId inside the service — never from params / query / body.

function requireActorUserId(actor: AuthenticatedActor | undefined): string {
  if (!actor) {
    throw new AppError({ statusCode: 401, code: "UNAUTHORIZED", message: "Authentication required" });
  }
  return actor.userId;
}

export const getOrderRequestOptionsController: RequestHandler<
  Record<string, never>,
  ApiSuccessResponse<CustomerOrderRequestOptions>
> = async (req, res, next) => {
  try {
    const data = await getOrderRequestOptions(requireActorUserId(req.actor));
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

export const listCustomerOrderRequestsController: RequestHandler<
  Record<string, never>,
  ApiListResponse<CustomerOrderRequest>
> = async (req, res, next) => {
  try {
    const query = req.query as unknown as ListOrderRequestsQuery;
    const { items, total } = await listCustomerOrderRequests(requireActorUserId(req.actor), query);
    res.json({
      success: true,
      data: items,
      meta: { page: query.page, limit: query.limit, total, totalPages: Math.ceil(total / query.limit) },
    });
  } catch (error) {
    next(error);
  }
};

export const getCustomerOrderRequestController: RequestHandler<
  { id: string },
  ApiSuccessResponse<CustomerOrderRequest>
> = async (req, res, next) => {
  try {
    const data = await getCustomerOrderRequest(requireActorUserId(req.actor), req.params.id);
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

export const createCustomerOrderRequestController: RequestHandler<
  Record<string, never>,
  ApiSuccessResponse<CustomerOrderRequest>,
  CreateOrderRequestInput
> = async (req, res, next) => {
  try {
    const data = await createCustomerOrderRequest(requireActorUserId(req.actor), req.body);
    res.status(201).json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

export const cancelCustomerOrderRequestController: RequestHandler<
  { id: string },
  ApiSuccessResponse<CustomerOrderRequest>
> = async (req, res, next) => {
  try {
    const data = await cancelCustomerOrderRequest(requireActorUserId(req.actor), req.params.id);
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
};
