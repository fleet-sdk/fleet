---
"@fleet-sdk/common": patch
---

Make `isHex()` accept only raw hex strings. `0x`-prefixed and whitespace-padded strings now return `false`, matching what `hex.decode()` accepts
