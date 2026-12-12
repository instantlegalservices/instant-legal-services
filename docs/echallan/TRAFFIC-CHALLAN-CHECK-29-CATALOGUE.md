# Traffic Challan ₹29 Catalogue Product

This migration adds a dedicated one-time catalogue product with slug `traffic-challan-check-29` at ₹29 INR. It does not modify the existing `ils-enquiry-fee-199` product, its ₹299 active price, existing orders, or existing CRM/payment logic.

The product is intended only for the optional ILS initial challan check/review service. The government portal remains free and government challan amounts are paid by the customer directly on official channels.

This migration is a catalogue prerequisite, not a public launch:
- No public page or checkout is changed.
- No order is created automatically.
- No customer payment is enabled by this migration alone.
- No government data source or live challan status integration is added.
- Existing UPI proof verification and CRM flows remain unchanged.

Before activation, the customer journey must collect minimum challan identifiers/documents with consent, create a same-matter order through the existing authenticated checkout, record a single-use ₹29 credit, and support the ₹220 balance only after verified eligibility and explicit acceptance. Regular Court cases must instead receive an itemized professional quote.
