---
"@fleet-sdk/common": patch
---

Fix `decimalize()` misplacing the sign of negative fractional values, e.g. `decimalize(-150n, 2)` returned `-1.-5` instead of `-1.5`
