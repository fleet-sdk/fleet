# Fleet SDK

[![npm](https://img.shields.io/npm/v/@fleet-sdk/core?logo=npm)](https://www.npmjs.com/package/@fleet-sdk/core) [![Checks](https://img.shields.io/github/actions/workflow/status/fleet-sdk/fleet/ci.yml?logo=githubactions)](https://github.com/fleet-sdk/fleet/actions) [![Coverage](https://img.shields.io/codecov/c/gh/fleet-sdk/fleet?logo=codecov)](https://app.codecov.io/gh/fleet-sdk/fleet) [![License](https://img.shields.io/github/license/fleet-sdk/fleet)](/LICENSE)

Fleet (Fluent Ergo Toolset) is a set of TypeScript packages for building, signing, and testing [Ergo](https://ergoplatform.org/) transactions, in the browser, on the server, or at the edge.

- **Fluent transaction building.** Describe what a transaction should do. Fleet selects the inputs, calculates the change, and guards against accidental token burns.
- **Runs anywhere.** The core packages are pure TypeScript with no native dependencies, tested in Node.js, browser, and edge environments.
- **Contract tooling.** Compile ErgoScript and run it against a mock chain from your test runner.
- **Modular.** Tree-shakeable packages that share one set of types, so you install only what you need.

**[Getting Started](https://fleet-sdk.github.io/fleet/getting-started)** · **[Documentation](https://fleet-sdk.github.io/fleet/)** · **[Cookbook](https://fleet-sdk.github.io/fleet/cookbook/)** · **[API Reference](https://fleet-sdk.github.io/fleet/api/)** · **[llms.txt](https://fleet-sdk.github.io/fleet/llms.txt)** (for AI assistants)

## Quick Start

Requires Node.js 22 or later, Bun, or a modern browser.

```sh
npm install @fleet-sdk/core @fleet-sdk/blockchain-providers
```

Build a transaction that sends 1 ERG, using live mainnet data:

```ts
import { ErgoGraphQLProvider } from "@fleet-sdk/blockchain-providers";
import { OutputBuilder, TransactionBuilder } from "@fleet-sdk/core";

const sender = "9iPgSVU3yrRnTxtJC6hYA7bS5mMqZtjeJHrT3fNdLV7JZVpY5By"; // replace with your address
const recipient = "9gNvAv97W71Wm33GoXgSQBFJxinFubKvE6wh2dEhFTSgYEe783j";

const provider = new ErgoGraphQLProvider("https://gql.ergoplatform.com/");
const [tip] = await provider.getHeaders({ take: 1 });
const inputs = await provider.getBoxes({ where: { address: sender } });

const unsignedTransaction = new TransactionBuilder(tip.height)
  .from(inputs)
  .to(new OutputBuilder(1_000_000_000n, recipient)) // 1 ERG, in nanoERG
  .sendChangeTo(sender)
  .payMinFee()
  .build();

console.log(unsignedTransaction.toEIP12Object());
```

The result is unsigned. To send it, sign with a [browser wallet](https://fleet-sdk.github.io/fleet/wallet-interaction) or with your [own keys](https://fleet-sdk.github.io/fleet/guide/keys-and-signing).

## Packages

Most applications start with `core` and add others as they need them.

| Package                                                              | Use it to                                                                | Version                                                                                                                                      |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------: |
| [`@fleet-sdk/core`](/packages/core/)                                 | Build transactions and outputs; work with addresses, ErgoTrees and boxes | [![npm](https://img.shields.io/npm/v/@fleet-sdk/core?label=)](https://www.npmjs.com/package/@fleet-sdk/core)                                 |
| [`@fleet-sdk/wallet`](/packages/wallet/)                             | Generate mnemonics, derive keys, and sign transactions or messages       | [![npm](https://img.shields.io/npm/v/@fleet-sdk/wallet?label=)](https://www.npmjs.com/package/@fleet-sdk/wallet)                             |
| [`@fleet-sdk/blockchain-providers`](/packages/blockchain-providers/) | Query boxes, transactions and headers; submit signed transactions        | [![npm](https://img.shields.io/npm/v/@fleet-sdk/blockchain-providers?label=)](https://www.npmjs.com/package/@fleet-sdk/blockchain-providers) |
| [`@fleet-sdk/serializer`](/packages/serializer/)                     | Encode and decode register values and other Sigma data                   | [![npm](https://img.shields.io/npm/v/@fleet-sdk/serializer?label=)](https://www.npmjs.com/package/@fleet-sdk/serializer)                     |
| [`@fleet-sdk/compiler`](/packages/compiler/)                         | Compile ErgoScript, powered by Sigma.js                                  | [![npm](https://img.shields.io/npm/v/@fleet-sdk/compiler?label=)](https://www.npmjs.com/package/@fleet-sdk/compiler)                         |
| [`@fleet-sdk/mock-chain`](/packages/mock-chain/)                     | Run transactions against contracts in unit tests                         | [![npm](https://img.shields.io/npm/v/@fleet-sdk/mock-chain?label=)](https://www.npmjs.com/package/@fleet-sdk/mock-chain)                     |
| [`@fleet-sdk/crypto`](/packages/crypto/)                             | Hash and encode bytes                                                    | [![npm](https://img.shields.io/npm/v/@fleet-sdk/crypto?label=)](https://www.npmjs.com/package/@fleet-sdk/crypto)                             |
| [`@fleet-sdk/common`](/packages/common/)                             | Shared types and utilities used by the other packages                    | [![npm](https://img.shields.io/npm/v/@fleet-sdk/common?label=)](https://www.npmjs.com/package/@fleet-sdk/common)                             |

### Plugins

Plugins add protocol support to the transaction builder.

| Package                                                | Use it to                                              | Version                                                                                                                                |
| ------------------------------------------------------ | ------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------: |
| [`@fleet-sdk/babel-fees-plugin`](/plugins/babel-fees/) | Pay network fees with tokens instead of ERG            | [![npm](https://img.shields.io/npm/v/@fleet-sdk/babel-fees-plugin?label=)](https://www.npmjs.com/package/@fleet-sdk/babel-fees-plugin) |
| [`@fleet-sdk/ageusd-plugin`](/plugins/ageusd/)         | Mint and redeem SigmaUSD stablecoins and reserve coins | [![npm](https://img.shields.io/npm/v/@fleet-sdk/ageusd-plugin?label=)](https://www.npmjs.com/package/@fleet-sdk/ageusd-plugin)         |

## Contributing

Contributions are welcome. Read the [contributing guide](/CONTRIBUTING.md) for the setup and pull request guidelines, and [open an issue](https://github.com/fleet-sdk/fleet/issues) to report a bug or suggest a feature.

## License

[MIT](/LICENSE)
