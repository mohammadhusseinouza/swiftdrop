import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { paths } from '../../routes/paths';
import { getOrderTypeLabel } from '../orders/orderStatus';
import { StatusPill } from './StatusPill';
import { formatDate, formatMoney } from '../../lib/format';
import type { CustomerOrderSummary } from '../../services/domain.types';

/**
 * Compact table view of the Customer's "My Orders" page — the same
 * `CustomerOrderSummary` rows as the card view, for scanning many orders at
 * once. READ-ONLY; every figure is the server's own value (formatMoney only),
 * status wording comes from the canonical customer-safe StatusPill. On narrow
 * screens the table scrolls horizontally inside its panel, never the page.
 */
export function CustomerOrdersTable({ orders }: { orders: ReadonlyArray<CustomerOrderSummary> }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-sd-line bg-card shadow-sd-card">
      <table className="w-full min-w-[760px] text-left text-sm">
        <thead className="border-b border-sd-line bg-sd-sunken text-xs font-semibold text-sd-text-muted">
          <tr>
            <th scope="col" className="px-4 py-3">Order</th>
            <th scope="col" className="px-4 py-3">Receiver</th>
            <th scope="col" className="px-4 py-3">Type</th>
            <th scope="col" className="px-4 py-3">Status</th>
            <th scope="col" className="px-4 py-3">Created</th>
            <th scope="col" className="px-4 py-3 text-right">Order amount</th>
            <th scope="col" className="px-4 py-3 text-right">Delivery fee</th>
            <th scope="col" className="px-4 py-3 text-right">To collect</th>
            <th scope="col" className="px-4 py-3">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-sd-line-subtle">
          {orders.map((order) => (
            <tr key={order.id} className="align-middle hover:bg-sd-sunken/60">
              <td className="px-4 py-3">
                <Link
                  to={paths.customer.orderDetail(order.id)}
                  className="font-semibold whitespace-nowrap text-sd-ink hover:text-sd-red-text hover:underline"
                >
                  {order.orderNumber}
                </Link>
                <div className="text-xs whitespace-nowrap text-sd-text-muted">{order.trackingCode}</div>
              </td>
              <td className="max-w-[220px] px-4 py-3">
                <div className="truncate font-medium text-sd-ink">{order.receiverName}</div>
                <div className="truncate text-xs text-sd-text-muted">{order.receiverArea}</div>
              </td>
              <td className="px-4 py-3 whitespace-nowrap text-sd-text-2">{getOrderTypeLabel(order.orderType)}</td>
              <td className="px-4 py-3">
                <StatusPill status={order.status} tone="brand" />
              </td>
              <td className="px-4 py-3 whitespace-nowrap text-sd-text-2">{formatDate(order.createdAt)}</td>
              <td className="px-4 py-3 text-right whitespace-nowrap tabular-nums text-sd-text-2">
                {formatMoney(order.orderAmount)}
              </td>
              <td className="px-4 py-3 text-right whitespace-nowrap tabular-nums text-sd-text-2">
                {formatMoney(order.deliveryFee)}
              </td>
              <td className="px-4 py-3 text-right font-semibold whitespace-nowrap tabular-nums text-sd-red-text">
                {formatMoney(order.amountToCollect)}
              </td>
              <td className="px-4 py-3 text-right">
                <Link
                  to={paths.customer.orderDetail(order.id)}
                  aria-label={`View order ${order.orderNumber}`}
                  className="inline-flex size-8 items-center justify-center rounded-[8px] border border-sd-line text-sd-ink hover:border-sd-red hover:text-sd-red-text"
                >
                  <ChevronRight className="size-4" aria-hidden="true" />
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
