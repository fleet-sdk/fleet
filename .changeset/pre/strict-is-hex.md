---
"@fleet-sdk/common": minor
---

**Behavior change:** `isHex()` now accepts only raw hex strings. `0x`-prefixed and whitespace-padded strings return `false`, matching what `hex.decode()` accepts
