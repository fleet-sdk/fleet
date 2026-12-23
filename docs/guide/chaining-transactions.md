---
description: "Build dependent transactions together with `chain()`, spending outputs before they are on-chain."
---

# Chaining Transactions

Sometimes one transaction isn't enough: you need to spend outputs that only exist once another transaction runs. A minted token, for example, can't be split across outputs in the transaction that mints it. This page shows how to build dependent transactions together with `chain()`.

**Assumed knowledge:** [Building Transactions](/transaction-building) and [Sending and Minting Tokens](/guide/tokens).

## Why You Can Spend Outputs Before They Exist

An unsigned transaction's ID doesn't depend on signatures, so Fleet knows the ID, and therefore every output's box ID, as soon as a transaction is built. A second transaction can reference those outputs as inputs immediately. Both can be signed together and submitted in order; nodes accept a transaction spending outputs of another transaction that's still in the mempool.

## Minting and Distributing in One Go

Suppose an event organizer mints three tickets and sends one to each guest. Minting must happen in one output, and distribution needs a second transaction:

```ts
import { OutputBuilder, SAFE_MIN_BOX_VALUE, TransactionBuilder } from "@fleet-sdk/core";

const GUESTS = [
  "9gNvAv97W71Wm33GoXgSQBFJxinFubKvE6wh2dEhFTSgYEe783j",
  "9fhJkRaSoPfzE9rA3e4ptK51xvyNsLKonYN1xje5LWaLukx7iX2",
  "9i2bQmRpCPLmDdVgBNyeAy7dDXqBQfjvcxVVt5YMzbDud6AvJS8"
];

const chain = new TransactionBuilder(height)
  .from(inputs)
  .to(new OutputBuilder(SAFE_MIN_BOX_VALUE * 3n, changeAddress).mintToken({ name: "Ticket", amount: 3n }))
  .sendChangeTo(changeAddress)
  .payMinFee()
  .build()
  .chain((child, parent) => {
    const mintingBox = parent.outputs[0];
    const ticketId = mintingBox.assets[0].tokenId;

    return child
      .from(mintingBox)
      .to(GUESTS.map((guest) => new OutputBuilder(SAFE_MIN_BOX_VALUE, guest).addTokens({ tokenId: ticketId, amount: 1n })));
  });
```

`chain()` calls your function with two arguments:

- `parent`: the transaction you just built, with final output box IDs.
- `child`: a new `TransactionBuilder` that is already set up with the parent's height, its **change outputs as inputs**, the same fee, and the same change address.

Return the configured builder (Fleet builds it), an already-built transaction, or another chain. The minting box isn't change, so the example adds it with `child.from()`.

## Signing and Submitting a Chain

`chain()` returns an `ErgoUnsignedTransactionChain`. Convert it with `toEIP12Object()` to get an array of transactions in order, then sign and submit them in that order:

<!-- no-typecheck -->
```ts
for (const unsigned of chain.toEIP12Object()) {
  const signed = await ergo.sign_tx(unsigned);
  await ergo.submit_tx(signed);
}
```

Use `toArray()` to get the `ErgoUnsignedTransaction` objects, or `first()` to get the first one.

Each transaction is signed separately, so the user sees one prompt per transaction, and the parent must reach the mempool before the child is submitted. If the user rejects the second prompt, the first transaction still happens.

## Chaining More Than Two

Call `chain()` again inside the callback, on the transaction you build there, to create longer chains. Each step receives its own parent:

```ts
new TransactionBuilder(height)
  .from(inputs)
  .to(new OutputBuilder(1_000_000n, "9gNvAv97W71Wm33GoXgSQBFJxinFubKvE6wh2dEhFTSgYEe783j"))
  .sendChangeTo(changeAddress)
  .payMinFee()
  .build()
  .chain((child) =>
    child
      .to(new OutputBuilder(1_000_000n, "9fhJkRaSoPfzE9rA3e4ptK51xvyNsLKonYN1xje5LWaLukx7iX2"))
      .build()
      .chain((grandchild) =>
        grandchild.to(new OutputBuilder(1_000_000n, "9i2bQmRpCPLmDdVgBNyeAy7dDXqBQfjvcxVVt5YMzbDud6AvJS8"))
      )
  );
```

`chain()` is only available on transactions produced by `TransactionBuilder.build()`, because the child builder copies the parent's settings.

## Next Steps

- [Writing Plugins](/guide/plugins): package reusable transaction logic.
- [`ErgoUnsignedTransaction.chain()` reference](/api/core/models#ergounsignedtransaction).
