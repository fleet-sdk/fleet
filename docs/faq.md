---
description: "Answers to common questions, and fixes for common build, signing, and contract errors."
---

# FAQ & Troubleshooting

## General

### Which package do I need?

Start with `@fleet-sdk/core`. Add `@fleet-sdk/serializer` for register data, `@fleet-sdk/blockchain-providers` to read the chain outside a browser wallet, `@fleet-sdk/wallet` to sign without a browser wallet, and `@fleet-sdk/compiler` with `@fleet-sdk/mock-chain` for contract development. See [How the Packages Fit Together](/guide/introduction#how-the-packages-fit-together).

### Does Fleet work in the browser?

Yes. The core packages are pure TypeScript and tested in browser and edge environments. Keep `@fleet-sdk/compiler` and `@fleet-sdk/mock-chain` out of browser bundles: they include the multi-megabyte Sigma.js interpreter.

### Can I use it with JavaScript instead of TypeScript?

Yes. The packages ship compiled ES modules and CommonJS. Remove the type annotations from the examples.

### Why are amounts `bigint` and not `number`?

nanoERG and token amounts are 64-bit integers. A JavaScript `number` represents integers exactly only up to 2<sup>53</sup> − 1, beyond which amounts silently lose precision. Fleet accepts amounts as `bigint` or numeric strings and returns `bigint`. See [Amounts and Decimals](/ergo/amounts).

### Does Fleet support testnet?

Yes. Transactions and ErgoTrees are identical on both networks; only address encoding differs. Pass `Network.Testnet` when encoding addresses, the same value (or `"testnet"`) as `network` when compiling, and use a testnet provider and wallet. See [Encoding for the Other Network](/guide/addresses#encoding-for-the-other-network).

## Building Transactions

### `build()` throws `InsufficientInputs`, but the wallet has enough ERG

The target includes more than the payment: the miner fee, the minimum value of every output, and the minimum value of each change box. Wallets with many tokens but little ERG often hit this, and so do payments that leave a tiny amount of ERG as change. Inspect `error.unreached` to see exactly what's missing. See [Change Boxes Cost ERG Too](/best-practices/fees#change-boxes-cost-erg-too).

### `build()` throws "it's not possible to burn ERG"

The inputs hold more ERG than the outputs and fee, and there's nowhere for the rest to go. Add `sendChangeTo()`.

### `build()` throws `NotAllowedTokenBurning`

Tokens from the selected inputs aren't in any output. Usually `sendChangeTo()` is missing. If you mean to burn them, declare it with `burnTokens()`; see [Burning Tokens](/token-burning).

### `build()` throws `InvalidInput`

An input's `boxId` doesn't match its contents, which means the box object was modified or assembled incorrectly. Pass boxes exactly as a wallet or provider returned them.

### `Prover` throws "Unable to find the corresponding secret for the input"

Keys passed as an array only sign P2PK inputs that belong to them. For an input guarded by a contract, assign the key by input index: `signTransaction(unsigned, { 0: key })`. See [Signing a Transaction](/guide/keys-and-signing#signing-a-transaction).

### How do I know the token ID before minting?

It's the box ID of the first input, which you only know after selection. Build the transaction and read `transaction.inputs[0].boxId`. See [Minting a New Token](/guide/tokens#minting-a-new-token).

### My minted token has no name in wallets

Fleet writes the EIP-4 name, description, and decimals only if the minting output has no registers. If you set any register yourself, write `R4`–`R6` too, as in [Mint a Picture NFT](/cookbook/mint-nft).

### The wallet rejects my transaction object

Pass `transaction.toEIP12Object()`, not the `ErgoUnsignedTransaction` itself or `toPlainObject()`. Wallets need the full input boxes.

## Contracts and Testing

### My transaction builds but the network rejects it

`build()` doesn't run contracts. Check that the transaction satisfies every input's contract, including output order and register types, by executing it on a [`MockChain`](/guide/testing-contracts). The interpreter's error message usually names the failing condition.

### `MockChain.execute()` fails with "Tree root should be real but was UnprovenSchnorr"

The transaction needs a signature from a key that wasn't available. Check that the right party is in `signers`, and that the boxes belong to that party.

### The key from `ErgoHDKey.fromMnemonic()` has a different address than my wallet

`fromMnemonic()` returns the key at `m/44'/429'/0'/0`, the parent of the wallet's addresses. Call `deriveChild(0)` for the first address. See [Deriving Keys and Addresses](/guide/keys-and-signing#deriving-keys-and-addresses).

## Getting Help

- Search or open an issue on [GitHub](https://github.com/fleet-sdk/fleet/issues).
- Ask the Ergo developer community through the channels listed at [ergoplatform.org](https://ergoplatform.org/).
- For protocol questions, see the [Ergo documentation](https://docs.ergoplatform.com/).
