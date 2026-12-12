-- Record the ₹29 challan-check credit only after the existing UPI verifier
-- writes a verified payment row. This migration does not create balance orders,
-- expose ledger rows to clients, or enable a public checkout.
BEGIN;

CREATE TABLE IF NOT EXISTS public.ils_challan_fee_credits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  source_service_request_id uuid NOT NULL UNIQUE
    REFERENCES public.service_requests(id) ON DELETE RESTRICT,
  source_order_id uuid NOT NULL UNIQUE
    REFERENCES public.orders(id) ON DELETE RESTRICT,
  credit_amount numeric(12,2) NOT NULL DEFAULT 29.00
    CHECK (credit_amount = 29.00),
  currency text NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  status text NOT NULL DEFAULT 'available'
    CHECK (status IN ('available','reserved','redeemed','refunded','void')),
  applied_to_order_id uuid UNIQUE
    REFERENCES public.orders(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  redeemed_at timestamptz,
  CONSTRAINT ils_challan_credit_redemption_consistency CHECK (
    (status IN ('available','refunded','void') AND applied_to_order_id IS NULL AND redeemed_at IS NULL)
    OR
    (status IN ('reserved','redeemed') AND applied_to_order_id IS NOT NULL)
  )
);

ALTER TABLE public.ils_challan_fee_credits ENABLE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE public.ils_challan_fee_credits FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ils_challan_fee_credits TO service_role;

CREATE OR REPLACE FUNCTION public.ils_record_verified_challan_check_credit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_order public.orders%rowtype;
  v_request public.service_requests%rowtype;
  v_item_count integer;
  v_service_ids uuid[];
  v_service_slugs text[];
BEGIN
  IF NEW.status IS DISTINCT FROM 'paid' THEN
    RETURN NEW;
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = NEW.order_id
  FOR UPDATE;

  IF NOT FOUND OR v_order.service_request_id IS NULL
     OR v_order.total <> 29.00 OR v_order.currency <> 'INR' THEN
    RETURN NEW;
  END IF;

  SELECT * INTO v_request
  FROM public.service_requests
  WHERE id = v_order.service_request_id
    AND user_id = v_order.user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  SELECT count(*), array_agg(oi.service_id ORDER BY oi.id),
         array_agg(s.slug ORDER BY oi.id)
    INTO v_item_count, v_service_ids, v_service_slugs
  FROM public.order_items oi
  JOIN public.services s ON s.id = oi.service_id
  WHERE oi.order_id = v_order.id;

  IF v_item_count <> 1 OR v_service_ids IS NULL
     OR cardinality(v_service_ids) <> 1
     OR v_service_ids[1] IS DISTINCT FROM v_request.service_id
     OR v_service_slugs[1] IS DISTINCT FROM 'traffic-challan-check-29' THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.ils_challan_fee_credits (
    user_id, source_service_request_id, source_order_id
  )
  VALUES (v_order.user_id, v_request.id, v_order.id)
  ON CONFLICT (source_order_id) DO NOTHING;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.ils_record_verified_challan_check_credit() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS ils_record_verified_challan_check_credit_trg ON public.payments;
CREATE TRIGGER ils_record_verified_challan_check_credit_trg
AFTER INSERT OR UPDATE OF status ON public.payments
FOR EACH ROW
WHEN (NEW.status = 'paid')
EXECUTE FUNCTION public.ils_record_verified_challan_check_credit();

COMMENT ON TABLE public.ils_challan_fee_credits IS
  'Private ledger of single-use ₹29 credits created only from verified paid orders for traffic-challan-check-29. No client access; redemption workflow is a separate reviewed change.';

COMMIT;
