---
"@fleet-sdk/mock-chain": minor
---

**Behavior change:** `mockHeaders()` now returns headers from newest to oldest, with each `parentId` pointing to the header one block below, instead of chaining them in reverse
