---
"@fleet-sdk/wallet": minor
---

**Behavior change:** `ErgoHDKey` now owns its key material and wipes temporary private key copies after use. `wipePrivateData()` no longer wipes the source `HDKey`, which must be wiped separately, and `hasPrivateKey()` no longer implies that `chainCode` is present, use `isExtended()` for that
