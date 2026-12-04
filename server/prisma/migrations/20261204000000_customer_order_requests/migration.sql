-- IDEMPOTENT
-- ============================================================================
-- Customer Order Requests — OR.2: database foundation
--
-- Business rules:  docs/requirements.md §57
-- Contract:        docs/implementation_plan.md §64 ("Database contract (OR.2)")
-- Rules:           CLAUDE.md §78
--
-- A customer (whose access is switched on) submits an order REQUEST; an employee
-- converts it into a normal order through createOrder, or rejects it. A request
-- is NOT an order: nothing here writes to or alters `orders`.
--
-- ADDITIVE ONLY:
--   * customers.order_requests_enabled BOOLEAN NOT NULL DEFAULT false — off for
--     every existing customer (no backfill beyond the column default).
--   * New enum OrderRequestStatus and new table customer_order_requests.
--   * orders gets NO column; the link is customer_order_requests.converted_order_id
--     (UNIQUE: one request becomes at most one order).
--   * One new permission, customer.order_requests.manage_own, granted to the
--     CUSTOMER role and to ADMIN (ADMIN holds every permission, like the existing
--     customer.*_own codes). On a database without those roles nothing is granted.
--
-- Constraint and index names equal the names Prisma derives, so `prisma migrate
-- diff` reports no drift. The CHECK constraints exist only in this SQL (documented
-- with /// comments on the Prisma model).
--
-- Safe to re-run: every object is guarded (IF NOT EXISTS / catalog lookups /
-- ON CONFLICT DO NOTHING).
-- ============================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- Enum
-- ---------------------------------------------------------------------------

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
                 WHERE t.typname = 'OrderRequestStatus' AND n.nspname = 'public') THEN
    CREATE TYPE public."OrderRequestStatus" AS ENUM ('PENDING', 'CONVERTED', 'REJECTED', 'CANCELLED');
  END IF;
END
$$;

-- ---------------------------------------------------------------------------
-- Per-customer access switch (requirements §57.1)
-- ---------------------------------------------------------------------------

ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS order_requests_enabled BOOLEAN NOT NULL DEFAULT false;

-- ---------------------------------------------------------------------------
-- customer_order_requests
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.customer_order_requests (
  id                       UUID                        NOT NULL DEFAULT gen_random_uuid(),
  request_number           VARCHAR(50)                 NOT NULL,
  customer_id              UUID                        NOT NULL,
  submitted_by_user_id     UUID                        NOT NULL,
  status                   public."OrderRequestStatus" NOT NULL DEFAULT 'PENDING',
  receiver_name            VARCHAR(200)                NOT NULL,
  receiver_phone           VARCHAR(30)                 NOT NULL,
  receiver_alt_phone       VARCHAR(30),
  receiver_area_id         UUID                        NOT NULL,
  receiver_area            VARCHAR(150)                NOT NULL,
  receiver_address         VARCHAR(500)                NOT NULL,
  receiver_building_floor  VARCHAR(200),
  receiver_map_link        VARCHAR(1000),
  receiver_instructions    TEXT,
  description              TEXT                        NOT NULL,
  package_count            INTEGER                     NOT NULL DEFAULT 1,
  package_notes            TEXT,
  order_amount             DECIMAL(14,2)               NOT NULL,
  parcel_intake_preference public."ParcelIntakeMethod" NOT NULL,
  customer_notes           TEXT,
  rejection_reason         TEXT,
  reviewed_by_id           UUID,
  reviewed_at              TIMESTAMPTZ(3),
  cancelled_at             TIMESTAMPTZ(3),
  converted_order_id       UUID,
  created_at               TIMESTAMPTZ(3)              NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at               TIMESTAMPTZ(3)              NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT customer_order_requests_pkey PRIMARY KEY (id)
);

CREATE UNIQUE INDEX IF NOT EXISTS customer_order_requests_request_number_key
  ON public.customer_order_requests (request_number);

-- One request can become at most one order (backstop for concurrent conversion).
CREATE UNIQUE INDEX IF NOT EXISTS customer_order_requests_converted_order_id_key
  ON public.customer_order_requests (converted_order_id);

-- Management queue (status filter, oldest/newest first).
CREATE INDEX IF NOT EXISTS customer_order_requests_status_created_at_idx
  ON public.customer_order_requests (status, created_at);

-- Customer's own list + pending cap count.
CREATE INDEX IF NOT EXISTS customer_order_requests_customer_id_created_at_idx
  ON public.customer_order_requests (customer_id, created_at);

DO $$
BEGIN
  -- Foreign keys (RESTRICT: a request is history and must keep its references).
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'customer_order_requests_customer_id_fkey') THEN
    ALTER TABLE public.customer_order_requests
      ADD CONSTRAINT customer_order_requests_customer_id_fkey
      FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE RESTRICT ON UPDATE NO ACTION;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'customer_order_requests_submitted_by_user_id_fkey') THEN
    ALTER TABLE public.customer_order_requests
      ADD CONSTRAINT customer_order_requests_submitted_by_user_id_fkey
      FOREIGN KEY (submitted_by_user_id) REFERENCES public.users(id) ON DELETE RESTRICT ON UPDATE NO ACTION;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'customer_order_requests_receiver_area_id_fkey') THEN
    ALTER TABLE public.customer_order_requests
      ADD CONSTRAINT customer_order_requests_receiver_area_id_fkey
      FOREIGN KEY (receiver_area_id) REFERENCES public.areas(id) ON DELETE RESTRICT ON UPDATE NO ACTION;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'customer_order_requests_reviewed_by_id_fkey') THEN
    ALTER TABLE public.customer_order_requests
      ADD CONSTRAINT customer_order_requests_reviewed_by_id_fkey
      FOREIGN KEY (reviewed_by_id) REFERENCES public.users(id) ON DELETE RESTRICT ON UPDATE NO ACTION;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'customer_order_requests_converted_order_id_fkey') THEN
    ALTER TABLE public.customer_order_requests
      ADD CONSTRAINT customer_order_requests_converted_order_id_fkey
      FOREIGN KEY (converted_order_id) REFERENCES public.orders(id) ON DELETE RESTRICT ON UPDATE NO ACTION;
  END IF;

  -- CHECKs (SQL-only; documented on the Prisma model).
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cor_converted_order_chk') THEN
    ALTER TABLE public.customer_order_requests
      ADD CONSTRAINT cor_converted_order_chk
      CHECK ((status = 'CONVERTED') = (converted_order_id IS NOT NULL));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cor_rejection_reason_chk') THEN
    ALTER TABLE public.customer_order_requests
      ADD CONSTRAINT cor_rejection_reason_chk
      CHECK (status <> 'REJECTED' OR (rejection_reason IS NOT NULL AND btrim(rejection_reason) <> ''));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cor_order_amount_chk') THEN
    ALTER TABLE public.customer_order_requests
      ADD CONSTRAINT cor_order_amount_chk
      CHECK (order_amount >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cor_package_count_chk') THEN
    ALTER TABLE public.customer_order_requests
      ADD CONSTRAINT cor_package_count_chk
      CHECK (package_count >= 1);
  END IF;
END
$$;

-- ---------------------------------------------------------------------------
-- Permission (requirements §57.8): catalog 35 -> 36
-- ---------------------------------------------------------------------------

INSERT INTO public.permissions (code, name, description)
VALUES (
  'customer.order_requests.manage_own',
  'Manage Own Order Requests',
  'Allow a customer to submit, view and cancel only their own order requests.'
)
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE r.code IN ('CUSTOMER', 'ADMIN')
  AND p.code = 'customer.order_requests.manage_own'
ON CONFLICT (role_id, permission_id) DO NOTHING;

COMMIT;
