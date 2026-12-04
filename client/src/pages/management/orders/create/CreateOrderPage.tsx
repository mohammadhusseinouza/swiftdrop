import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

import { paths } from '../../../../routes/paths';
import { useCreateOrderMutation } from '../../../../services/ordersApi';
import { PageHeader } from '../../../../components/data-display/PageHeader';

import { CREATE_ORDER_DEFAULTS } from './createOrder.schema';
import { CreateOrderForm } from './CreateOrderForm';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function CreateOrderPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [createOrder] = useCreateOrderMutation();

  // Optional preselection: `/management/orders/new?customerId=<uuid>` (used by
  // the "Create order" action on the Customer Detail page). Only a well-formed
  // UUID is honoured; the customer picker resolves the label and the backend
  // still validates the reference on submit.
  const preselectedCustomerId = (() => {
    const raw = searchParams.get('customerId');
    return raw && UUID_RE.test(raw) ? raw : '';
  })();

  return (
    <CreateOrderForm
      defaultValues={
        preselectedCustomerId
          ? { ...CREATE_ORDER_DEFAULTS, customerId: preselectedCustomerId }
          : CREATE_ORDER_DEFAULTS
      }
      submitOrder={(request) => createOrder(request).unwrap()}
      onCreated={(order, assigned) =>
        navigate(paths.management.orderDetail(order.id), {
          state: {
            justCreated: true,
            assigned,
            orderNumber: order.orderNumber,
            trackingCode: order.trackingCode,
          },
        })
      }
      onLeave={() => navigate(paths.management.orders)}
      header={(attemptLeave) => (
        <>
          <button
            type="button"
            onClick={attemptLeave}
            className="inline-flex items-center gap-1 text-sm text-ink-muted hover:text-ink"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to orders
          </button>

          <PageHeader
            size="lg"
            title="Create Order"
            description="Create a new delivery order. The server generates the order number, tracking code and status."
          />
        </>
      )}
    />
  );
}
