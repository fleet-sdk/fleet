---
description: "Send tokens from a wallet that has no ERG, paying the fee through a Babel box."
---

# Pay Fees with Tokens

**Task:** a user holds SigUSD but no ERG and wants to send 10 SigUSD to a friend. Pay the network fee by swapping a little SigUSD through a Babel box.

**Uses:** [Babel Fees](/guide/babel-fees), [Sending and Minting Tokens](/guide/tokens), [Wallet Interaction](/wallet-interaction).

## Solution

```ts
import { BabelSwapPlugin, buildBabelContract, getTokenPrice, isValidBabelBox } from "@fleet-sdk/babel-fees-plugin";
import { ErgoGraphQLProvider } from "@fleet-sdk/blockchain-providers";
import { OutputBuilder, RECOMMENDED_MIN_FEE_VALUE, SAFE_MIN_BOX_VALUE, TransactionBuilder } from "@fleet-sdk/core";

const SIGUSD = "03faf2cb329f2e90d6d23b58d91bbb6c046aa143261cc21f52fbe2824bfcbf04";
const provider = new ErgoGraphQLProvider("https://gql.ergoplatform.com/");

export async function sendSigUsd(recipient: string, amount: bigint): Promise<string> {
  // The recipient's box needs ERG too, so the swap must cover it as well as the fee.
  const ergNeeded = RECOMMENDED_MIN_FEE_VALUE + SAFE_MIN_BOX_VALUE;

  const candidates = (await provider.getBoxes({ where: { ergoTree: buildBabelContract(SIGUSD) } })).filter(
    isValidBabelBox
  );

  // Pick the best price, then swap only enough tokens to release the ERG needed.
  const babelBox = candidates.sort((a, b) => Number(getTokenPrice(b) - getTokenPrice(a)))[0];
  if (!babelBox) throw new Error("No Babel box is available for SigUSD right now.");

  const price = getTokenPrice(babelBox);
  const tokensToSwap = (ergNeeded + price - 1n) / price; // round up

  const transaction = new TransactionBuilder(await ergo.get_current_height())
    .from(await ergo.get_utxos())
    .to(new OutputBuilder(SAFE_MIN_BOX_VALUE, recipient).addTokens({ tokenId: SIGUSD, amount }))
    .extend(BabelSwapPlugin(babelBox, { tokenId: SIGUSD, amount: tokensToSwap }))
    .payMinFee()
    .sendChangeTo(await ergo.get_change_address())
    .build();

  return ergo.submit_tx(await ergo.sign_tx(transaction.toEIP12Object()));
}
```

Call it with `sendSigUsd(friendAddress, 1000n)` to send 10.00 SigUSD.

## How It Works

1. **Count all the ERG the transaction needs.** The fee is 0.0011 ERG and the friend's box needs 0.001 ERG to exist; together they're what the swap must release.
2. **Round the token amount up.** Integer division rounds down, which would release slightly too little ERG.
3. **The plugin adds the Babel box as an input** and recreates it with the swapped tokens, so the transaction now has ERG to spend. The builder pays the fee and the recipient from it, and selects the user's SigUSD boxes to supply both the payment and the swapped tokens.
4. **The user's boxes still need a little ERG.** Every box holds some ERG, so the user's existing SigUSD boxes bring their own ERG into the transaction; leftover ERG returns as change.

`BabelSwapPlugin()` throws if the chosen box can't release `tokensToSwap × price` and still keep its minimum value; try the next candidate in that case.

## Next Steps

- [Test a Time-Locked Contract](/cookbook/time-locked-contract): the last recipe.
- [`@fleet-sdk/babel-fees-plugin` reference](/api/babel-fees-plugin).
