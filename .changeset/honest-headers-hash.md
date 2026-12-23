---
"@fleet-sdk/mock-chain": minor
---

Calculate the ids of mocked headers from their contents instead of generating them randomly, as `sigmastate-js@0.6` derives header ids by itself and rejects contexts whose `parentId`s don't match. Custom contexts passed to `execute()` must now follow the same rule and include `unparsedBytes` in each header, or be created with `mockBlockchainStateContext()`.
