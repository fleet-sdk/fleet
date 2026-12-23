---
"@fleet-sdk/core": patch
---

Fix `ErgoAddress.toP2SH()` hashing the full ErgoTree instead of the proposition bytes, which produced addresses whose boxes cannot be spent. Constant-segregated trees now throw, as their P2SH hash cannot be derived from the raw tree bytes
