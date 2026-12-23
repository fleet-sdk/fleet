---
"@fleet-sdk/serializer": patch
---

Fix `SigmaByteReader.readBool()` reading non-zero bytes other than `0x01` as `false`
