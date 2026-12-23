---
description: "Destroy unwanted tokens from a wallet, showing the user exactly what will be burned first."
---

# Burn Tokens

**Task:** a user wants to permanently destroy spam tokens that were airdropped to their wallet. Show them exactly what will be burned, then do it.

**Uses:** [Burning Tokens](/token-burning), [Wallet Interaction](/wallet-interaction).

## Solution

```ts
import { TransactionBuilder } from "@fleet-sdk/core";

type TokenToBurn = { tokenId: string; amount: bigint; name: string }; // amount in base units

export async function burnTokens(tokens: TokenToBurn[], confirm: (summary: string) => Promise<boolean>) {
  const changeAddress = await ergo.get_change_address();

  const transaction = new TransactionBuilder(await ergo.get_current_height())
    .from(await ergo.get_utxos())
    .burnTokens(tokens.map(({ tokenId, amount }) => ({ tokenId, amount })))
    .sendChangeTo(changeAddress)
    .payMinFee()
    .build();

  // Describe the burn from the built transaction, not from the request.
  const summary = transaction.burning.tokens
    .map((burned) => {
      const token = tokens.find((t) => t.tokenId === burned.tokenId);
      return `${burned.amount} ${token?.name ?? burned.tokenId}`;
    })
    .join(", ");

  if (!(await confirm(`This permanently destroys: ${summary}. Continue?`))) return;

  const signed = await ergo.sign_tx(transaction.toEIP12Object());
  return ergo.submit_tx(signed);
}
```

## How It Works

1. **`burnTokens()` declares the burn.** The builder selects boxes holding the tokens, burns exactly the declared amounts, and returns everything else in the change.
2. **The summary comes from the built transaction.** `transaction.burning` compares the transaction's inputs and outputs, so it reports what will actually happen, which is what the user should approve. Its amounts are in base units; to show them with the token's decimals, see [Converting at the Edges](/ergo/amounts#converting-at-the-edges).
3. **Nothing else can be burned.** Any token not declared in `burnTokens()` that would disappear makes `build()` throw `NotAllowedTokenBurning`.

Burning is irreversible. Ask for confirmation in your own interface before the wallet prompt, as shown.

## Next Steps

- [Consolidate Small Boxes](/cookbook/consolidate-utxos): tidy up the wallet's boxes afterwards.
- [Security](/best-practices/security): other ways a transaction can lose funds.
