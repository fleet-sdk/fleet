---
"@fleet-sdk/core": patch
---

Fix `validateAddress()` throwing on empty, non-Base58, or too short strings, it now returns `false`
