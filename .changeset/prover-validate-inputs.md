---
"@fleet-sdk/wallet": minor
---

Validate the contents of all inputs and data inputs against their `boxId` in `Prover.signTransaction()` and `Prover.signInput()`. **Behavior change:** signing now throws if any of them doesn't match.
