import type { CustomerOrderRequest } from "../customer-order-requests/customer-order-request.types";
import type { OrderDetail } from "../orders/order.types";

// Management view of a customer order request (orders.create users only).
// Extends the customer DTO with the customer and the reviewer. The values are
// still the customer's ORIGINAL submission; the converted order holds the
// employee's final values.
export interface ManagementOrderRequest extends CustomerOrderRequest {
  customer: {
    id: string;
    customerNumber: string;
    name: string;
    isActive: boolean;
    orderRequestsEnabled: boolean;
  };
  reviewedBy: { id: string; name: string } | null;
}

export interface ConvertOrderRequestResult {
  request: ManagementOrderRequest;
  order: OrderDetail;
}
