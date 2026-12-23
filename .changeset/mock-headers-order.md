---
"@fleet-sdk/mock-chain": patch
---

Fix mocked headers being chained in reverse: `mockHeaders()` now returns headers from newest to oldest, with each `parentId` pointing to the header one block below
