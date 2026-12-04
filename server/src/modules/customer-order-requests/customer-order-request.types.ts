// Customer-safe DTOs for Customer Order Requests (requirements §57.5).
//
// Never contains: the reviewing employee's identity, submitted_by_user_id,
// internal notes, or any financial field beyond the order amount the customer
// entered. Values are the customer's ORIGINAL submission — conversion never
// rewrites them; the converted order (with the employee's final values) is
// reached through convertedOrder.id at /customer/me/orders/:id.

export type OrderRequestStatus = "PENDING" | "CONVERTED" | "REJECTED" | "CANCELLED";

export interface CustomerOrderRequest {
  id: string;
  requestNumber: string;
  status: OrderRequestStatus;
  receiver: {
    name: string;
    phone: string;
    altPhone: string | null;
    area: { id: string; name: string };
    address: string;
    buildingFloor: string | null;
    mapLink: string | null;
    instructions: string | null;
  };
  package: {
    description: string;
    packageCount: number;
    packageNotes: string | null;
  };
  /** Exact decimal string, as entered. */
  orderAmount: string;
  parcelIntakePreference: "ALREADY_AT_COMPANY" | "DRIVER_COLLECTION";
  customerNotes: string | null;
  /** Present only when status is REJECTED. */
  rejectionReason: string | null;
  submittedAt: string;
  /** When an employee converted or rejected it (who did is never exposed). */
  reviewedAt: string | null;
  cancelledAt: string | null;
  convertedOrder: { id: string; orderNumber: string; trackingCode: string } | null;
}

export interface CustomerOrderRequestOptions {
  /** True only for an active customer whose switch is on. */
  enabled: boolean;
  /** Active areas for the receiver area select (empty when not enabled). */
  areas: Array<{ id: string; name: string }>;
}
