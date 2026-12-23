---
"@fleet-sdk/serializer": patch
---

Fix VLQ encoding and decoding of unsigned 32-bit integers at and above 2^31, which were silently corrupted
