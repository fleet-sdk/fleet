---
"@fleet-sdk/serializer": minor
---

Add an optional `ergoTreeVersion` option to `serializeTransaction` and `deserializeTransaction` for version-aware context extension handling. Below ErgoTree version 3, an `Upcast` over a constant in a context extension value is stripped from the serialized bytes and from the transaction id hash, while the parsed record keeps the unstripped form; with the option absent, extension values are written unchanged. The expression-framing extension path bypasses the Coll-element resolvability ban that register and constant parsing still enforces.
