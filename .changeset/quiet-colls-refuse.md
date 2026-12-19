---
"@fleet-sdk/serializer": patch
---

Reject Coll values whose element type the JVM reference cannot resolve at parse time (type variables, multi-arg function types, tuples containing them), matching sigma-state 6.0.7
