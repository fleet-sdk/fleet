---
"@fleet-sdk/common": patch
---

Fix `utxoFilter()` ignoring `max.count` when it is zero or negative, it now returns an empty array
