---
"@fleet-sdk/core": patch
---

Throw `InsufficientInputs` when the selected inputs can't cover the ERG or token targets, instead of returning an unbalanced transaction or crashing with unrelated errors
