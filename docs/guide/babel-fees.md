---
description: "Let users pay network fees with tokens instead of ERG, using Babel boxes."
typecheck: cumulative
---

# Babel Fees

Every Ergo transaction pays its miner fee in ERG, which is a problem for a user who holds only tokens: they can't move their SigUSD without first acquiring some ERG. **Babel Fees** solve this. Liquidity providers lock ERG in *Babel boxes* that buy a specific token at a fixed price, and a transaction can swap a few tokens for the ERG it needs. `@fleet-sdk/babel-fees-plugin` finds and uses these boxes.

**Assumed knowledge:** [Writing Plugins](/guide/plugins) and [Reading the Blockchain](/guide/blockchain-providers).

::: code-group

```bash [npm]
npm install @fleet-sdk/babel-fees-plugin
```

```bash [pnpm]
pnpm add @fleet-sdk/babel-fees-plugin
```

```bash [yarn]
yarn add @fleet-sdk/babel-fees-plugin
```

```bash [bun]
bun add @fleet-sdk/babel-fees-plugin
```

:::

## How a Babel Box Works

Each Babel box is locked by a contract dedicated to one token ID. It stores the provider's key in `R4` and the price it pays per token unit, in nanoERG, in `R5`. A transaction may take ERG out of the box as long as it recreates the box with the matching amount of tokens added. The provider can collect the tokens later.

From the user's side: they give up some tokens, and the transaction gains ERG to spend on the fee.

## Finding a Babel Box for a Token

Babel contracts differ only by token ID, so the plugin can compute the exact ErgoTree to search for:

```ts
import { ErgoGraphQLProvider } from "@fleet-sdk/blockchain-providers";
import { buildBabelContract, getTokenPrice, isValidBabelBox } from "@fleet-sdk/babel-fees-plugin";

const SIGUSD = "03faf2cb329f2e90d6d23b58d91bbb6c046aa143261cc21f52fbe2824bfcbf04";
const provider = new ErgoGraphQLProvider("https://gql.ergoplatform.com/");

const babelBoxes = (await provider.getBoxes({ where: { ergoTree: buildBabelContract(SIGUSD) } })).filter(
  isValidBabelBox
);
```

To find Babel boxes for every token at once, query by `templateHash` instead, using the hash of [`BABEL_FEE_CONTRACT_TEMPLATE`](/api/babel-fees-plugin#babel-fee-contract-template).

`isValidBabelBox()` checks the contract and the register types, so filter with it before trusting a box's price. Then pick a box that has enough ERG at a price you accept. `getTokenPrice()` returns the price per token unit in nanoERG:

```ts
const tokensToSwap = 1n; // 0.01 SigUSD, since SigUSD has 2 decimals
const needed = 1_100_000n; // the miner fee

const babelBox = babelBoxes
  .filter((box) => tokensToSwap * getTokenPrice(box) >= needed)
  .sort((a, b) => Number(getTokenPrice(b) - getTokenPrice(a)))[0]; // best price first
```

## Paying the Fee with Tokens

Pass the box and the token amount to `BabelSwapPlugin`. The ERG it releases becomes available to the whole transaction:

```ts
import { BabelSwapPlugin } from "@fleet-sdk/babel-fees-plugin";
import { TransactionBuilder } from "@fleet-sdk/core";

const transaction = new TransactionBuilder(height)
  .from(inputs) // the user's boxes, holding SigUSD
  .extend(BabelSwapPlugin(babelBox, { tokenId: SIGUSD, amount: tokensToSwap }))
  .payMinFee()
  .sendChangeTo(changeAddress)
  .build();
```

The plugin spends the Babel box, recreates it with less ERG and more SigUSD, and tells the contract which output is the recreated box through a context extension. The builder selects the user's SigUSD boxes to provide the tokens, as with any other output.

`BabelSwapPlugin()` throws when it's created if the box isn't a valid Babel box, if it's for a different token, or if taking `amount × price` would leave it below the minimum box value. Any ERG released beyond the fee goes to the user's change.

## Next Steps

- [AgeUSD (SigmaUSD)](/guide/ageusd): mint and redeem stablecoins.
- [Pay Fees with Tokens](/cookbook/babel-fee-payment): the complete flow with a browser wallet.
- [`@fleet-sdk/babel-fees-plugin` reference](/api/babel-fees-plugin).
