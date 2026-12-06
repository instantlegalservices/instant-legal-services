-- Seed only source-confirmed Bareilly administrative geography.
-- Source: https://bareilly.nic.in/tehsil/
-- The district administration lists six tehsils: Bareilly, Aonla, Bahedi,
-- Fareedpur, Meerganj and Nawabganj.
-- These ILS_* codes are internal stable identifiers, NOT claimed LGD codes.
-- Keep every record in REVIEW until official code/jurisdiction evidence is
-- captured and independently checked. No authority records are fabricated.

insert into public.gov_states (state_code, state_name, status)
values ('ILS-UP', 'Uttar Pradesh', 'REVIEW')
on conflict (state_code) do nothing;

with up_state as (
  select id
  from public.gov_states
  where state_code = 'ILS-UP'
),
bareilly as (
  insert into public.gov_districts (state_id, district_code, district_name, status)
  select id, 'ILS-UP-BLY', 'Bareilly', 'REVIEW'
  from up_state
  on conflict (state_id, district_code) do nothing
  returning id, state_id
),
district_row as (
  select id, state_id from bareilly
  union all
  select d.id, d.state_id
  from public.gov_districts d
  join up_state s on s.id = d.state_id
  where d.district_code = 'ILS-UP-BLY'
  and not exists (select 1 from bareilly)
)
insert into public.gov_tehsils (district_id, tehsil_code, tehsil_name, status)
select d.id, x.tehsil_code, x.tehsil_name, 'REVIEW'
from district_row d
cross join (values
  ('ILS-UP-BLY-BAREILLY', 'Bareilly'),
  ('ILS-UP-BLY-AONLA', 'Aonla'),
  ('ILS-UP-BLY-BAHEDI', 'Bahedi'),
  ('ILS-UP-BLY-FAREEDPUR', 'Fareedpur'),
  ('ILS-UP-BLY-MEERGANJ', 'Meerganj'),
  ('ILS-UP-BLY-NAWABGANJ', 'Nawabganj')
) as x(tehsil_code, tehsil_name)
on conflict (district_id, tehsil_code) do nothing;
