---
"@fleet-sdk/common": patch
---

Fix `chunk()` looping forever or dropping elements on invalid sizes, it now throws a `RangeError`. Returned chunks never alias the input array
