---
"@fleet-sdk/wallet": patch
---

Fix `ErgoHDKey#isNeutered()` narrowing the key to `never` when it returns `false`. It now returns a plain `boolean`
