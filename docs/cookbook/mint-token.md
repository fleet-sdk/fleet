---
description: "Issue a fungible token from a browser wallet and get its token ID."
---

# Mint a Token

**Task:** let a user issue their own fungible token, such as loyalty points or a community currency, from a browser wallet, and show them the new token's ID.

**Uses:** [Sending and Minting Tokens](/guide/tokens), [Wallet Interaction](/wallet-interaction).

## Solution

```ts
import { OutputBuilder, SAFE_MIN_BOX_VALUE, TransactionBuilder } from "@fleet-sdk/core";

type NewTokenForm = {
  name: string;
  description: string;
  supply: bigint; // in base units: 1,000,000.00 tokens with 2 decimals is 100_000_000n
  decimals: number; // 0 to 19 is practical
};

export async function mintToken(form: NewTokenForm): Promise<{ tokenId: string; transactionId: string }> {
  if (form.supply <= 0n) throw new Error("Supply must be positive.");
  if (!Number.isInteger(form.decimals) || form.decimals < 0) throw new Error("Decimals must be 0 or more.");

  const owner = await ergo.get_change_address();

  const transaction = new TransactionBuilder(await ergo.get_current_height())
    .from(await ergo.get_utxos())
    .to(
      new OutputBuilder(SAFE_MIN_BOX_VALUE, owner).mintToken({
        name: form.name,
        description: form.description,
        decimals: form.decimals,
        amount: form.supply
      })
    )
    .sendChangeTo(owner)
    .payMinFee()
    .build();

  const tokenId = transaction.inputs[0].boxId; // a new token's ID is the first input's box ID

  const signed = await ergo.sign_tx(transaction.toEIP12Object());
  const transactionId = await ergo.submit_tx(signed);

  return { tokenId, transactionId };
}
```

## How It Works

1. **Supply is in base units.** On-chain amounts are integers, and `decimals` only tells wallets where to put the decimal point. A supply of `100_000_000n` with 2 decimals displays as 1,000,000.00. See [Amounts and Decimals](/ergo/amounts).
2. **The token is minted into the user's own address.** It arrives in a box holding 0.001 ERG.
3. **Fleet writes the metadata.** `mintToken()` stores the name, description, and decimals in registers `R4`–`R6` following EIP-4, which is what wallets and explorers display.
4. **The token ID is known before signing.** It's the box ID of the first selected input, so you can show it, or store it in your database, while the wallet prompt is still open.

The supply can never be increased later, and the name and decimals can't be changed. Show the user a summary before calling `sign_tx()`.

## Next Steps

- [Mint a Picture NFT](/cookbook/mint-nft): a one-of-a-kind token with artwork.
- [Pay Many Recipients](/cookbook/airdrop): distribute the new token.
