---
"@fleet-sdk/serializer": minor
---

**Behavior change:** Reading an integer or a length past the end of the input now throws instead of returning zero. `SConstant.from()` and box and transaction deserialization throw for such truncated data, and `decode()` returns `undefined`
