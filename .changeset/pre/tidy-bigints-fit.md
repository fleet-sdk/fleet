---
"@fleet-sdk/serializer": patch
---

Reject out-of-range values instead of silently wrapping them: `SByte` on serialization, `SBigInt` on deserialization, and unsigned 32-bit and 64-bit VLQ integers on both
