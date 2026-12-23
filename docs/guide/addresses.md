---
description: "Convert between addresses, ErgoTrees, and public keys with `ErgoAddress`, and validate user input."
---

# Working with Addresses

Users type and paste base58 addresses, but boxes store ErgoTrees and contracts store public keys. This page shows how to move between those representations with `ErgoAddress`, and how to check an address before you send funds to it.

**Assumed knowledge:** [Addresses and Networks](/ergo/addresses).

## Checking an Address Before Using It

A payment form should reject a mistyped address before anything is built. `validateAddress()` checks the base58 encoding, the checksum, and the address type, and for P2PK addresses it also checks the public key:

```ts
import { validateAddress } from "@fleet-sdk/core";

validateAddress("9gNvAv97W71Wm33GoXgSQBFJxinFubKvE6wh2dEhFTSgYEe783j"); // true
validateAddress("9gNvAv97W71Wm33GoXgSQBFJxinFubKvE6wh2dEhFTSgYEe783k"); // false, bad checksum
validateAddress("not an address"); // false
```

It accepts addresses of both networks, so check the network too. A form handler that accepts only mainnet addresses:

```ts
import { ErgoAddress, Network } from "@fleet-sdk/core";

function isMainnetAddress(input: string): boolean {
  return validateAddress(input) && ErgoAddress.getNetworkType(input) === Network.Mainnet;
}
```

## Parsing an Address

To get at what an address contains, parse it with `ErgoAddress.fromBase58()`. Parsing validates the checksum and throws `InvalidAddress` if it doesn't match:

```ts
const address = ErgoAddress.fromBase58("9gNvAv97W71Wm33GoXgSQBFJxinFubKvE6wh2dEhFTSgYEe783j");

address.type; // AddressType.P2PK
address.network; // Network.Mainnet
address.ergoTree; // "0008cd02f4e68cc2…"
```

## Converting Between Addresses and ErgoTrees

Box data from wallets and providers contains ErgoTree hex strings. To show the owner of a box as an address:

```ts
const [box] = inputs;
const owner = ErgoAddress.fromErgoTree(box.ergoTree).encode();
```

And to go the other way, use the `ergoTree` property, as shown when parsing above. You rarely need to do this yourself: `OutputBuilder`, `sendChangeTo()`, and other Fleet APIs accept either form.

## Working with Public Keys

A P2PK address is a public key with a prefix and a checksum. `getPublicKeys()` extracts the key, which you need when storing an owner in a register or a contract constant:

```ts
const [publicKey] = ErgoAddress.fromBase58("9iPgSVU3yrRnTxtJC6hYA7bS5mMqZtjeJHrT3fNdLV7JZVpY5By").getPublicKeys();
```

For P2S and P2SH addresses it returns an empty array, because those addresses don't contain a single key.

To build an address from a public key, for example one derived with [`ErgoHDKey`](/guide/keys-and-signing):

<!-- no-typecheck -->
```ts
const fromKey = ErgoAddress.fromPublicKey(publicKey);
```

## Encoding for the Other Network

The same ErgoTree has a different address on each network. Pass the network to `encode()`:

```ts
const mainnet = ErgoAddress.fromBase58("9iPgSVU3yrRnTxtJC6hYA7bS5mMqZtjeJHrT3fNdLV7JZVpY5By");

mainnet.encode(Network.Testnet); // "3WzUq2FrrSWdNkBB9QQzGwdPR2yoCGENFNFwQKCtUzYVoriN2FAz"
```

When creating an address from an ErgoTree or a public key, the network defaults to mainnet. Pass `Network.Testnet` as the second argument to `fromErgoTree()` or `fromPublicKey()` when working on testnet.

## Next Steps

- [Wallet Interaction](/wallet-interaction): get the user's addresses from their wallet.
- [Compiling Contracts](/guide/compiling-contracts): create the ErgoTree for a P2S address.
- [`ErgoAddress` reference](/api/core/models#ergoaddress).
