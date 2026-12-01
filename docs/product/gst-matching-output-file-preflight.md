# GST Matching Offline Tool output file preflight

## Purpose
This local-only preflight binds a redacted Matching Offline Tool CSV fixture to a reviewer checklist using an exact SHA-256 digest. It composes output-specific provenance validation with the metadata-only evidence validator.

## Required provenance
The manifest requires source kind `gstn_matching_output_csv`, fixture ID, source authority, UTC acquisition timestamp, return period, exact tool version, safe CSV basename, SHA-256, and explicit redaction attestations.

## Safety and limits
- Accepts CSV files up to 25 MiB and reads the file exactly once.
- Computes SHA-256 over that byte snapshot before accepting the evidence review.
- Does not parse CSV rows, headers, values, delimiters, or encodings.
- Does not upload, persist, log, or return file bytes or taxpayer rows.
- The reviewer checklist is bound to the exact fixture ID, digest, and tool version.
- A complete checklist advances only to independent semantics review; it does not establish GSTN parity or authorize automated reconciliation.

A genuine, redacted output fixture from the current official Matching Offline Tool remains necessary before implementing CSV parsing or matching-result mapping.
