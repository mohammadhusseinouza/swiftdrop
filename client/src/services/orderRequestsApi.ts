import { api } from './api';
import { cleanParams } from './queryParams';
import { unwrapData, unwrapList } from './unwrap';
import type { ApiListResponse, ApiSuccessResponse, Paginated, PaginationParams } from './apiTypes';
import type { ManagementOrderRequest, OrderDetail, OrderRequestStatus } from './domain.types';
import type { CreateOrderRequest } from './ordersApi';

/**
 * Customer Order Requests — Management review queue (OR.5; backend OR.4).
 * Every endpoint requires orders.create server-side. A request is not an order:
 * only `convert` creates one, through the same backend createOrder path as
 * POST /orders, so it invalidates the same domains Create Order does.
 */

export interface ListOrderRequestsParams extends PaginationParams {
  status?: OrderRequestStatus;
  search?: string;
}

export interface ConvertOrderRequestResult {
  request: ManagementOrderRequest;
  order: OrderDetail;
}

/** How often the navigation badge refreshes (a new request can arrive any time). */
export const ORDER_REQUEST_BADGE_POLL_MS = 60_000;

export const orderRequestsApi = api.injectEndpoints({
  endpoints: (builder) => ({
    getOrderRequests: builder.query<Paginated<ManagementOrderRequest>, ListOrderRequestsParams | void>({
      query: (params) => ({ url: '/order-requests', params: cleanParams({ ...(params ?? {}) }) }),
      transformResponse: (r: ApiListResponse<ManagementOrderRequest>) => unwrapList(r),
      providesTags: (result) => [
        { type: 'OrderRequest', id: 'LIST' },
        ...(result?.items ?? []).map((r) => ({ type: 'OrderRequest' as const, id: r.id })),
      ],
    }),

    getOrderRequestPendingCount: builder.query<{ pending: number }, void>({
      query: () => ({ url: '/order-requests/pending-count' }),
      transformResponse: (r: ApiSuccessResponse<{ pending: number }>) => unwrapData(r),
      providesTags: [{ type: 'OrderRequest', id: 'COUNT' }],
    }),

    getOrderRequest: builder.query<ManagementOrderRequest, string>({
      query: (id) => ({ url: `/order-requests/${id}` }),
      transformResponse: (r: ApiSuccessResponse<ManagementOrderRequest>) => unwrapData(r),
      providesTags: (_res, _err, id) => [{ type: 'OrderRequest', id }],
    }),

    rejectOrderRequest: builder.mutation<ManagementOrderRequest, { id: string; reason: string }>({
      query: ({ id, reason }) => ({ url: `/order-requests/${id}/reject`, method: 'POST', body: { reason } }),
      transformResponse: (r: ApiSuccessResponse<ManagementOrderRequest>) => unwrapData(r),
      invalidatesTags: (_res, _err, { id }) => [
        { type: 'OrderRequest', id },
        { type: 'OrderRequest', id: 'LIST' },
        { type: 'OrderRequest', id: 'COUNT' },
      ],
    }),

    convertOrderRequest: builder.mutation<ConvertOrderRequestResult, { id: string; body: CreateOrderRequest }>({
      // customerId is forced server-side from the request; it is still sent so
      // the body is the exact Create Order shape.
      query: ({ id, body }) => ({ url: `/order-requests/${id}/convert`, method: 'POST', body }),
      transformResponse: (r: ApiSuccessResponse<ConvertOrderRequestResult>) => unwrapData(r),
      invalidatesTags: (_res, _err, { id }) => [
        { type: 'OrderRequest', id },
        { type: 'OrderRequest', id: 'LIST' },
        { type: 'OrderRequest', id: 'COUNT' },
        // Same domains as Create Order (ordersApi.createOrder).
        { type: 'Order', id: 'LIST' },
        { type: 'Driver', id: 'LIST' },
        { type: 'DriverOrder', id: 'LIST' },
        { type: 'Dashboard', id: 'ROOT' },
        { type: 'Report', id: 'LIST' },
        'CustomerReceiver',
      ],
    }),
  }),
});

export const {
  useGetOrderRequestsQuery,
  useGetOrderRequestPendingCountQuery,
  useGetOrderRequestQuery,
  useRejectOrderRequestMutation,
  useConvertOrderRequestMutation,
} = orderRequestsApi;
