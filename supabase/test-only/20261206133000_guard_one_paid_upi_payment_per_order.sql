-- TEST-only database guard: at most one paid ledger payment per order.
-- Preflight fails closed; no legacy payment rows are changed or deleted.
DO $preflight$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.payments
    WHERE status = 'paid' AND order_id IS NOT NULL
    GROUP BY order_id
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'DUPLICATE_PAID_PAYMENTS_PER_ORDER';
  END IF;
END;
$preflight$;

CREATE UNIQUE INDEX IF NOT EXISTS payments_one_paid_per_order_idx
  ON public.payments(order_id)
  WHERE status = 'paid' AND order_id IS NOT NULL;
