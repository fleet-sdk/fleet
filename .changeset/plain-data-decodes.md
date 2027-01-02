---
"@fleet-sdk/serializer": minor
---

Return the data directly from `decodeAs()` instead of an `SConstant`, as in `decodeAs(register, SLong) ?? 0n`. Compare the result with `undefined` to check for failures, since `0`, `0n`, and `false` are valid data
