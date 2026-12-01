# GST fixture review preflight

This local-only composition binds three already separate controls into one ordered check:

1. Validate fixture provenance and verify the selected local file's SHA-256 using the existing fixture integrity verifier.
2. Validate the reviewer-authored scenario coverage record against the normalized manifest returned by integrity verification.
3. Return sanitized integrity metadata and coverage counts/statuses only.

The fixture file is read once by the existing integrity verifier. The composition does not parse or persist fixture bytes, upload data, inspect evidence references, infer JSON paths or workbook headers, or make GSTN parity claims.

A successful result advances only to independent source-mapping review. A coverage gap is reported separately from an integrity failure. This module is not wired into website UI or any Production path.
