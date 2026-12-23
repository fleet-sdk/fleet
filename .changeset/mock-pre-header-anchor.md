---
"@fleet-sdk/mock-chain": minor
---

**Behavior change:** contracts executed by `MockChain` now see `HEIGHT` equal to `chain.height`, instead of `chain.height + 1`, and the current chain timestamp, instead of one 20 minutes behind
