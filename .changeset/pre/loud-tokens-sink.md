---
"@fleet-sdk/core": patch
---

Fix `OutputBuilder.build()` silently dropping tokens with negative amounts; it now throws `InsufficientTokenAmount`
