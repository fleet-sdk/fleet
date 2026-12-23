---
"@fleet-sdk/core": patch
---

Fix `ErgoBox.validate()` and `ErgoBox#isValid()` throwing on boxes that can't be serialized, such as one with a malformed `ergoTree`. They now return `false`
