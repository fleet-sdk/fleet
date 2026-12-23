---
"@fleet-sdk/common": patch
---

Fix `utxoFilter()` exceeding `max.aggregatedDistinctTokens`, and return an empty array when it is negative
