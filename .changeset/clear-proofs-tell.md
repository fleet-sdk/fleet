---
"@fleet-sdk/serializer": minor
---

Add a `signed` option to `deserializeTransaction()` to choose between signed and unsigned inputs. Without it, a signed transaction with no proofs, such as one that only spends contracts, is returned with unsigned inputs
