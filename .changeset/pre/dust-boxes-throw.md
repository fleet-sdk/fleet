---
"@fleet-sdk/core": minor
---

**Behavior change:** `TransactionBuilder.build()` now throws `InsufficientBoxValue` if any output, including the fee, holds less than the minimum box value. Use `settings.allowDustOutputs()` to opt out
