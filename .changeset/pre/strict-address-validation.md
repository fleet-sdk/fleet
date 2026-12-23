---
"@fleet-sdk/core": patch
---

Reject encoded message hashes (`ADH`), unknown address types, invalid networks, and P2SH hashes that are not 24 bytes long in address validation. `validateAddress()` now returns `false` instead of throwing on malformed strings
