---
"@fleet-sdk/mock-chain": minor
---

**Behavior change:** calculate the ids of mocked headers from their contents, as required by `sigmastate-js@0.6`. Custom contexts passed to `execute()` must follow the same rule and include `unparsedBytes` in each header, or be created with `mockBlockchainStateContext()`
