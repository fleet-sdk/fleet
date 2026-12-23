---
"@fleet-sdk/serializer": patch
---

Encode and decode box token and register counts as single unsigned bytes, matching SigmaState, and reject boxes with more than 255 tokens or 6 additional registers
