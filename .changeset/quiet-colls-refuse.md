---
"@fleet-sdk/serializer": patch
---

Reject Coll values whose element type the JVM reference cannot resolve at parse time (type variables, 0-arg, multi-arg, and type-parameterized function types, arity-2 tuples at top level or any nested tuple containing them), matching sigma-state 6.0.7
