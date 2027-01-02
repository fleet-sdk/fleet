---
description: "Index of the API reference by package, and the conventions it uses."
---

# API Reference

This reference lists every public export of every Fleet SDK package, grouped by package. Entries give the signature, parameters, return value, errors, and an example where one helps, with links to the guide pages that explain when to use them.

For a narrative introduction, start with the [Guide](/guide/introduction).

## Packages

| Package | Contents |
| --- | --- |
| **`@fleet-sdk/core`** | |
| [TransactionBuilder](/api/core/transaction-builder) | `TransactionBuilder`, its settings, and plugin types |
| [OutputBuilder](/api/core/output-builder) | `OutputBuilder`, box value helpers, and register types |
| [Box Selection](/api/core/box-selection) | `BoxSelector` and selection strategies |
| [Models](/api/core/models) | `ErgoAddress`, `ErgoTree`, `ErgoBox`, `ErgoUnsignedInput`, `ErgoUnsignedTransaction`, `ErgoMessage`, and collections |
| [Errors and Constants](/api/core/errors) | Error classes, re-exported constants and types, deprecated exports |
| [**`@fleet-sdk/common`**](/api/common) | Shared types, `Collection`, and utilities for arrays, `bigint`, UTxOs, and assertions |
| [**`@fleet-sdk/crypto`**](/api/crypto) | Hash functions, byte coders, random bytes |
| [**`@fleet-sdk/serializer`**](/api/serializer) | Sigma types and constants, box and transaction serialization |
| [**`@fleet-sdk/wallet`**](/api/wallet) | Mnemonics, `ErgoHDKey`, `Prover`, and word lists |
| [**`@fleet-sdk/compiler`**](/api/compiler) | `compile()` |
| [**`@fleet-sdk/mock-chain`**](/api/mock-chain) | `MockChain`, parties, execution, and mocking helpers |
| [**`@fleet-sdk/blockchain-providers`**](/api/blockchain-providers) | `ErgoGraphQLProvider`, `ErgoNodeProvider`, the provider interface, and networking helpers |
| [**`@fleet-sdk/babel-fees-plugin`**](/api/babel-fees-plugin) | `BabelSwapPlugin` and Babel contract utilities |
| [**`@fleet-sdk/ageusd-plugin`**](/api/ageusd-plugin) | `AgeUSDBank`, `SigmaUSDBank`, and `AgeUSDExchangePlugin` |

## Conventions

- **`Amount`** means `string | bigint`. Methods that accept an `Amount` convert it to `bigint`; values Fleet returns are `bigint`.
- **`OneOrMore<T>`** means a single `T` or an array of `T`.
- **`HexString`**, **`Base58String`**, and **`ErgoTreeHex`** are `string` aliases that document the expected encoding.
- Methods that return the same builder (`TransactionBuilder`, `OutputBuilder`) can be chained.
- Types not listed on a page are internal. If you depend on something internal, please [open an issue](https://github.com/fleet-sdk/fleet/issues) so it can be considered for the public API.
