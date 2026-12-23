---
"@fleet-sdk/mock-chain": minor
---

**Behavior change:** `MockChain` and `execute()` now reject transactions with outputs below the minimum box value, according to the `minValuePerByte` blockchain parameter
