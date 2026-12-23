---
description: "Connect to a browser wallet with EIP-12, read its boxes, and sign and submit transactions."
---

# Wallet Interaction

In a browser dApp, the user's keys live in their wallet, not in your code. This page shows how to connect to an EIP-12 wallet such as [Nautilus](https://docs.nautiluswallet.com/), get the data a transaction needs, and ask the user to sign it.

**Assumed knowledge:** [Building Transactions](/transaction-building) and [Wallets and Standards](/ergo/wallets).

The wallet API isn't part of Fleet. It's injected into the page by the wallet extension, following the dApp connector standard ([EIP-12](https://github.com/ergoplatform/eips/pull/23)). Fleet's role is to turn the wallet's data into a transaction and back into the format the wallet signs. All wallet methods return promises. This page covers the methods most dApps need; see the [Nautilus dApp connector docs](https://docs.nautiluswallet.com/dapp-connector/api-overview) for the full API.

## Step 1: Check for a Wallet

EIP-12 wallets inject an `ergoConnector` object into every page, with one entry per installed wallet. Check for it before showing a "Connect" button:

```ts
if (typeof ergoConnector === "undefined") {
  console.log("No Ergo wallet is installed");
} else if (ergoConnector.nautilus) {
  console.log("Nautilus is available");
}
```

The examples on this page use Nautilus. For another EIP-12 wallet, replace `nautilus` with the key that wallet registers under `ergoConnector`. The rest of the API is the same.

## Step 2: Request Access

Call `connect()` from a user action such as a button click. The wallet opens a prompt; it resolves `true` if the user approves:

```ts
const connected = await ergoConnector.nautilus?.connect();

if (!connected) {
  console.log("The user declined the connection");
}
```

After approval, the wallet injects a second object, `ergo`, the **context API**. Everything else on this page goes through it.

## Step 3: Get Balance

Before building a transaction you usually need the balance, an address for change, the spendable boxes, and the current height. Steps 3 to 6 get each of them.

`get_balance()` returns the total as a string of the smallest unit: nanoERG for ERG, or base units for a token.

```ts
const nanoErgs = await ergo.get_balance();
const sigUsd = await ergo.get_balance("03faf2cb329f2e90d6d23b58d91bbb6c046aa143261cc21f52fbe2824bfcbf04");
```

To get everything at once, pass `"all"`. It returns an array with one entry per asset, where ERG has the token ID `"ERG"`:

```ts
const balances = await ergo.get_balance("all"); // [{ tokenId: "ERG", balance: "1000000000" }, …]
```

Keep balances in this unit for calculations and convert them only to show them; see [Converting at the Edges](/ergo/amounts#converting-at-the-edges).

## Step 4: Get Addresses

```ts
const changeAddress = await ergo.get_change_address(); // the wallet's default address
const usedAddresses = await ergo.get_used_addresses(); // addresses with transaction history
const unusedAddresses = await ergo.get_unused_addresses(); // fresh addresses
```

Send change to `get_change_address()` so funds return to an address the wallet watches.

## Step 5: Fetch Boxes

`get_utxos()` returns the wallet's unspent boxes in the same shape `TransactionBuilder.from()` accepts:

```ts
const inputs = await ergo.get_utxos();
```

You can ask only for boxes holding a specific token, and optionally stop once an amount is reached:

```ts
const sigUsdBoxes = await ergo.get_utxos({
  tokens: [{ tokenId: "03faf2cb329f2e90d6d23b58d91bbb6c046aa143261cc21f52fbe2824bfcbf04", amount: "100" }]
});
```

If the wallet can't cover the requested amount, Nautilus returns an empty array instead of throwing.

Passing everything to the builder is usually simpler: the builder [selects](/guide/input-selection) only the boxes it needs.

## Step 6: Get the Current Height

```ts
const height = await ergo.get_current_height();
```

## Step 7: Sign a Transaction

Build the transaction, convert it with `toEIP12Object()`, and pass it to `sign_tx()`. The wallet shows the user what the transaction spends and creates, and resolves with the signed transaction if they approve:

```ts
import { OutputBuilder, TransactionBuilder } from "@fleet-sdk/core";

const unsignedTransaction = new TransactionBuilder(await ergo.get_current_height())
  .from(await ergo.get_utxos())
  .to(new OutputBuilder(1_000_000_000n, "9gNvAv97W71Wm33GoXgSQBFJxinFubKvE6wh2dEhFTSgYEe783j"))
  .sendChangeTo(await ergo.get_change_address())
  .payMinFee()
  .build()
  .toEIP12Object(); // [!code focus]

const signedTransaction = await ergo.sign_tx(unsignedTransaction); // [!code focus]
```

`toEIP12Object()` matters here. Wallets need the full contents of every input to show the user what is being spent, and the minimal format from `toPlainObject()` only includes box IDs.

If the user rejects the request, or the wallet can't sign an input, `sign_tx()` rejects. Nautilus rejects with a plain `{ code, info }` object, not an `Error` instance. Code `2` means the user declined, and `1` that the wallet couldn't produce a proof. Wrap the call in `try`/`catch` and treat a rejection as a normal outcome, not a crash.

## Step 8: Submit a Transaction

<!-- no-typecheck -->
```ts
const transactionId = await ergo.submit_tx(signedTransaction);
```

It resolves with the transaction ID once the node accepts the transaction into its mempool, and rejects otherwise. You can also submit through a [blockchain provider](/guide/blockchain-providers#submitting-a-signed-transaction), which is useful when you want to check the transaction first.

## Putting It Together

```ts
import { OutputBuilder, TransactionBuilder } from "@fleet-sdk/core";

async function pay(recipient: string, nanoErgs: bigint): Promise<string | undefined> {
  if (!(await ergoConnector.nautilus?.connect())) return;

  const unsignedTransaction = new TransactionBuilder(await ergo.get_current_height())
    .from(await ergo.get_utxos())
    .to(new OutputBuilder(nanoErgs, recipient))
    .sendChangeTo(await ergo.get_change_address())
    .payMinFee()
    .build()
    .toEIP12Object();

  try {
    const signedTransaction = await ergo.sign_tx(unsignedTransaction);
    return await ergo.submit_tx(signedTransaction);
  } catch (error) {
    console.error("The transaction was not sent:", error);
  }
}
```

## Next Steps

- [Send ERG from a Wallet](/cookbook/send-erg): this flow with address validation and error handling.
- [Storing Data in Registers](/guide/registers): attach data to outputs.
- [Controlling Input Selection](/guide/input-selection): start the Advanced guide.
