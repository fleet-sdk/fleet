---
description: "`BabelSwapPlugin` and Babel contract utilities."
---

# @fleet-sdk/babel-fees-plugin

Pay transaction fees with tokens through Babel boxes. Guide: [Babel Fees](/guide/babel-fees)

```bash
npm install @fleet-sdk/babel-fees-plugin
```

## BabelSwapPlugin()

Returns a plugin that swaps tokens for ERG through a Babel box.

```ts
function BabelSwapPlugin(babelBox: Box<Amount>, token: TokenAmount<Amount>): FleetPlugin
```

- **babelBox**: an unspent Babel box for `token.tokenId`.
- **token**: the token and amount, in base units, to give to the Babel box.
- **Throws**, when called:
  - `Invalid Babel Box.` if the box fails [`isValidBabelBox()`](#isvalidbabelbox);
  - if the box's contract is for a different token;
  - if `amount × price` would leave the box below `SAFE_MIN_BOX_VALUE`.

When the transaction is built, the plugin adds the Babel box as an input, with context variable `0` set to the index of the recreated box, and adds an output recreating the box with `amount × price` less ERG, the tokens added, and `R6` set to the spent box's ID.

**Example**

```ts
import { BabelSwapPlugin } from "@fleet-sdk/babel-fees-plugin";
import { TransactionBuilder } from "@fleet-sdk/core";

const [babelBox, ...walletBoxes] = inputs;

new TransactionBuilder(height)
  .from(walletBoxes)
  .extend(BabelSwapPlugin(babelBox, { tokenId: "03faf2cb329f2e90d6d23b58d91bbb6c046aa143261cc21f52fbe2824bfcbf04", amount: 2n }))
  .payMinFee()
  .sendChangeTo(changeAddress)
  .build();
```

## Utilities

### buildBabelContract()

Returns the Babel contract ErgoTree for a token. Use it to search for Babel boxes.

```ts
function buildBabelContract(tokenId: string): string
```

- **Throws** if `tokenId` isn't 64 hex characters.

### getTokenPrice()

Returns the price a Babel box pays per token unit, in nanoERG, read from `R5`.

```ts
function getTokenPrice(babelBox: Box<Amount>): bigint
```

- **Throws** if the box isn't a valid Babel box.

### isValidBabelBox()

Whether a box has a Babel contract, a `SigmaProp` in `R4`, and a `Long` in `R5`.

```ts
function isValidBabelBox(box: Box<Amount>): box is BabelBox
```

### isValidBabelContract()

Whether an ErgoTree is a Babel contract for any token.

```ts
function isValidBabelContract(ergoTree: string): boolean
```

### isBabelContractForTokenId()

Whether an ErgoTree is the Babel contract for a specific token.

```ts
function isBabelContractForTokenId(ergoTree: string, tokenId: string): boolean
```

### extractTokenIdFromBabelContract()

Returns the token ID a Babel contract accepts.

```ts
function extractTokenIdFromBabelContract(ergoTree: string): string
```

- **Throws** if the ErgoTree isn't a Babel contract.

## Constants

### BABEL_FEE_CONTRACT_TEMPLATE

The Babel contract template as a hex string: the ErgoTree without its header and constants, which is the same for every token. Hash it with the function your data provider uses to find Babel boxes for all tokens. The Ergo GraphQL API uses SHA-256.

**Example**

```ts
import { ErgoGraphQLProvider } from "@fleet-sdk/blockchain-providers";
import { BABEL_FEE_CONTRACT_TEMPLATE, isValidBabelBox } from "@fleet-sdk/babel-fees-plugin";
import { hex, sha256 } from "@fleet-sdk/crypto";

const provider = new ErgoGraphQLProvider("https://gql.ergoplatform.com/");
const templateHash = hex.encode(sha256(hex.decode(BABEL_FEE_CONTRACT_TEMPLATE)));
const boxes = await provider.getBoxes({ where: { templateHash } });
const babelBoxes = boxes.filter(isValidBabelBox);
```

## Types

| Type | Definition |
| --- | --- |
| `BabelBox` | `Box<Amount, R4ToR5Registers>`: a box with `R4` (provider's `SigmaProp`) and `R5` (price as `Long`) |
