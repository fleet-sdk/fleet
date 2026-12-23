---
"@fleet-sdk/wallet": minor
---

**Behavior change:** validate the contents of all inputs and data inputs against their `boxId` in `Prover.signTransaction()` and `Prover.signInput()`. Signing now throws if any of them doesn't match
