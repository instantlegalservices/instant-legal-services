-- Keep the database-backed homepage route aligned with the verified NextGen eChallan service path.
-- This is a forward-only metadata correction; it does not alter challan or payment records.
UPDATE public.ils_government_route_catalog
SET
  official_url = 'https://echallan.parivahan.nic.in/challan/challan-services',
  official_domain = 'echallan.parivahan.nic.in',
  description = 'Official NextGen eChallan services for checking pending challans, payment, receipts and grievances.',
  updated_at = now()
WHERE service_code = 'traffic-echallan';

