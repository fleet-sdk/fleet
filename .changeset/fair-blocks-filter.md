---
"@fleet-sdk/blockchain-providers": patch
---

Fix the `headerId` and `minHeight` filters of confirmed transactions, which `ErgoGraphQLProvider` left out of the query
