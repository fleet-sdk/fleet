---
description: "Send tokens in outputs, and mint new ones with EIP-4 metadata."
---

# Sending and Minting Tokens

Tokens move between boxes the same way ERG does. This page shows how to put existing tokens into an output and how to create a new token, using a coffee shop's loyalty points as the running example.

**Assumed knowledge:** [Building Transactions](/transaction-building) and the token rules in [Boxes, Registers, and Tokens](/ergo/boxes#tokens).

## Sending Tokens to Someone

To send tokens, add them to an output with `addTokens()`. Each token is a `tokenId` and an `amount` in the token's smallest unit:

```ts
import { OutputBuilder, SAFE_MIN_BOX_VALUE, TransactionBuilder } from "@fleet-sdk/core";

const SIGUSD = "03faf2cb329f2e90d6d23b58d91bbb6c046aa143261cc21f52fbe2824bfcbf04";

const transaction = new TransactionBuilder(height)
  .from(inputs)
  .to(
    new OutputBuilder(SAFE_MIN_BOX_VALUE, "9gNvAv97W71Wm33GoXgSQBFJxinFubKvE6wh2dEhFTSgYEe783j")
      .addTokens({ tokenId: SIGUSD, amount: 1250n }) // 12.50 SigUSD, which has 2 decimals
  )
  .sendChangeTo(changeAddress)
  .payMinFee()
  .build();
```

Every box must hold some ERG, even one that exists only to carry tokens. `SAFE_MIN_BOX_VALUE` (0.001 ERG) covers a box with a few tokens. [Fees and Box Values](/best-practices/fees#paying-the-exact-minimum-box-value) shows how to calculate the exact minimum instead.

The builder selects inputs that hold enough of each token, just as it does for ERG, and returns unused tokens in the change.

### Adding Several Tokens

`addTokens()` also accepts an array, and you can call it more than once:

```ts
new OutputBuilder(SAFE_MIN_BOX_VALUE, "9gNvAv97W71Wm33GoXgSQBFJxinFubKvE6wh2dEhFTSgYEe783j").addTokens([
  { tokenId: "03faf2cb329f2e90d6d23b58d91bbb6c046aa143261cc21f52fbe2824bfcbf04", amount: 1250n },
  { tokenId: "003bd19d0187117f130b62e1bcab0939929ff5c7709f843c5c4dd158949285d0", amount: 10n }
]);
```

If you add a token that is already in the output, the amounts are summed into a single entry, so the box never lists the same token twice by accident. Pass `{ sum: false }` as the second argument to append a separate entry instead.

A negative amount subtracts from what the output already holds, which is useful when recreating a contract box with `OutputBuilder.from()`. If you subtract more than it holds, building throws `InsufficientTokenAmount`.

Tokens with an amount of zero are dropped when the output is built. A single output can hold at most 100 distinct tokens; adding a 101st throws `MaxTokensOverflow`.

### Sending NFTs

An NFT is a token with a supply of one, so `addNfts()` takes only IDs:

```ts
new OutputBuilder(SAFE_MIN_BOX_VALUE, "9gNvAv97W71Wm33GoXgSQBFJxinFubKvE6wh2dEhFTSgYEe783j").addNfts(
  "7d672d1def471720ca5782fd6473e47e796d9ac0c138d9911346f118b2f6d9d9",
  "011d3364de07e5a26f0c4eef0852cddb387039a921b7154ef3cab22c6eda887f"
);
```

## Minting a New Token

Suppose the coffee shop wants to issue one million loyalty points, displayed with two decimals. `mintToken()` describes the new token:

```ts
const transaction = new TransactionBuilder(height)
  .from(inputs)
  .to(
    new OutputBuilder(SAFE_MIN_BOX_VALUE, changeAddress).mintToken({
      name: "Coffee Points",
      amount: 100_000_000n, // 1,000,000.00 with 2 decimals
      decimals: 2,
      description: "Loyalty points for Corner Coffee"
    })
  )
  .sendChangeTo(changeAddress)
  .payMinFee()
  .build();
```

You don't choose the token ID. On Ergo, a new token's ID must equal the box ID of the transaction's first input, and Fleet fills it in when the transaction is built. Read it from the result:

<!-- no-typecheck -->
```ts
const tokenId = transaction.inputs[0].boxId;
// or: transaction.outputs[0].assets[0].tokenId
```

Fleet also writes the [EIP-4](https://github.com/ergoplatform/eips/blob/master/eip-0004.md) metadata registers that wallets and explorers read: the name in `R4`, the description in `R5`, and the decimals in `R6`, each as UTF-8 text. That only happens if the output has no registers of its own. If you set registers on a minting output (for an NFT, for example), you must write `R4`–`R6` yourself; [Mint a Picture NFT](/cookbook/mint-nft) shows how.

### Minting Rules Fleet Enforces

Because there is only one first input, a transaction can mint only one new token. `build()` throws a `MalformedTransaction` error if two outputs call `mintToken()`. It also refuses a transaction that sends part of the freshly minted token to a second output in the same transaction. Mint into one box, then distribute the token in a [later transaction](/guide/chaining-transactions).

The amount must be greater than zero, and it is the whole supply, forever. Nothing can mint more of the same token ID later, so decide on the supply and decimals before you build.

## Next Steps

- [Burning Tokens](/token-burning): permanently destroy tokens.
- [Mint a Picture NFT](/cookbook/mint-nft): an NFT with artwork metadata.
- [`OutputBuilder` reference](/api/core/output-builder): `addTokens()`, `addNfts()`, and `mintToken()` in detail.
