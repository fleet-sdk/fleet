---
"@fleet-sdk/serializer": patch
---

Throw on out-of-bounds reads in `SigmaByteReader` and on writes exceeding the `SigmaByteWriter` capacity, instead of silently truncating data
