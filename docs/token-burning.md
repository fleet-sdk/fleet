---
description: "Burn tokens on purpose with `burnTokens()`, and how Fleet prevents accidental burning."
---

# Burning Tokens

Burning a token destroys it permanently. This page explains how burning happens on Ergo, why Fleet blocks it by default, and how to burn tokens on purpose.

**Assumed knowledge:** [Sending and Minting Tokens](/guide/tokens).

## How Tokens Get Burned

Ergo has no "burn" instruction. A token is burned whenever a transaction's inputs hold more of it than its outputs: the difference stops existing. ERG can't be burned this way, because inputs and outputs must hold exactly the same amount of ERG.

That makes accidental burns a real risk. Forget a token when writing the change by hand, and it's gone. To prevent that, `build()` compares inputs and outputs and throws a `NotAllowedTokenBurning` error if any token would disappear without you asking for it.

## Burning a Specific Amount

Suppose a game retires 100 units of an in-game currency held by the player. Declare the burn with `burnTokens()`:

```ts
import { OutputBuilder, TransactionBuilder } from "@fleet-sdk/core";

const GAME_GOLD = "03faf2cb329f2e90d6d23b58d91bbb6c046aa143261cc21f52fbe2824bfcbf04";

const transaction = new TransactionBuilder(height)
  .from(inputs)
  .burnTokens({ tokenId: GAME_GOLD, amount: 100n }) // [!code focus]
  .sendChangeTo(changeAddress)
  .payMinFee()
  .build();

transaction.burning; // { nanoErgs: 0n, tokens: [{ tokenId: GAME_GOLD, amount: 100n }] }
```

The builder selects inputs that hold at least 100 units, burns exactly 100, and returns the rest in the change. No outputs are needed besides the fee and change.

Amounts must be greater than zero. `burnTokens()` accepts one token or an array, and you can combine it with regular outputs in the same transaction. If the inputs don't hold enough of the token, `build()` throws `InsufficientInputs`.

Burning is permanent and can't be reversed. Fleet only lets you burn what you declare, so double-check token IDs and amounts before asking the user to sign. A wallet shows burned tokens in its confirmation screen, but users don't always read it.

## Allowing Burns You Build Yourself

Sometimes you construct outputs by hand and intentionally leave tokens out, for example when a contract requires a specific output layout and you don't want change. To accept any burn the transaction produces, turn on `allowTokenBurning()`:

```ts
new TransactionBuilder(height)
  .from(inputs)
  .to(new OutputBuilder(4_998_900_000n, "9gNvAv97W71Wm33GoXgSQBFJxinFubKvE6wh2dEhFTSgYEe783j"))
  .payMinFee()
  .configure((settings) => settings.allowTokenBurning()) // [!code focus]
  .build();
```

This turns the safety check off entirely for the transaction, so every token not placed in an output is burned. Prefer `burnTokens()`: it limits the burn to the tokens and amounts you named.

### Burns Requested by Plugins

[Plugins](/guide/plugins) can request burns through their context, but only if you allow it with `allowTokenBurningFromPlugins()`. Without it, a plugin that calls `burnTokens()` throws `NotAllowedTokenBurning`. `allowTokenBurning()` also covers plugins.

## Next Steps

- [Burn Tokens from a Wallet](/cookbook/burn-tokens): the full flow with a browser wallet.
- [Storing Data in Registers](/guide/registers): attach data to the boxes you create.
- [`TransactionBuilderSettings` reference](/api/core/transaction-builder#transactionbuildersettings).
