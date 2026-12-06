---
"@fleet-sdk/serializer": patch
"@fleet-sdk/core": patch
---

- Encode and decode box token/register counts, generic tuple arity, and context extension entry counts/IDs using single-byte widths matching SigmaState (`UByte` / `Byte`) and reject out-of-range counts, register gaps/unknown register keys, and trailing transaction bytes.
- Preserve wire context-extension byte order when computing `txId`, normalize mixed-proof signed transaction inputs consistently, and decode explicit nested-collection type code `0x18`.
- Accumulate duplicate token IDs within a single box during coin selection and reject non-positive minted token amounts in `OutputBuilder.build`.
