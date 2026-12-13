# Challan Credit Runtime E2E

The workflow runs the three challan migrations against a disposable PostgreSQL 17 service in GitHub Actions. It does not connect to Supabase TEST or Production and does not use real customer, order, payment, or UPI-provider data.

Synthetic scenarios verify:
- a verified ₹29 payment for the dedicated challan-check service creates one available credit;
- repeated paid events cannot create duplicate credits;
- another customer cannot use the credit;
- customer acceptance must match ₹249 gross assistance and ₹220 balance;
- the balance order retains the original CRM matter and ₹249 service line;
- retries and two independent concurrent PostgreSQL sessions converge on one balance order;
- the credit is redeemed only after the ₹220 payment row is marked paid;
- a pending UPI proof blocks admin release;
- an unpaid reservation can be released by an admin with timestamp, identity, and reason recorded.

This is database runtime coverage, not a live UPI provider integration test. No public checkout or website payment UI is enabled. Production remains untouched.
