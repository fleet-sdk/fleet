---
description: "Generate mnemonics, derive keys, and sign transactions and messages without a browser wallet."
typecheck: cumulative
---

# Keys and Signing

Browser dApps let the user's wallet sign. Back-end services, bots, tests, and wallets themselves need to hold keys and sign directly. This page shows how to do that with `@fleet-sdk/wallet`: generating mnemonics, deriving keys, signing transactions, and signing messages.

**Assumed knowledge:** [Building Transactions](/transaction-building), and the key derivation standard in [Wallets and Standards](/ergo/wallets).

::: code-group

```bash [npm]
npm install @fleet-sdk/wallet
```

```bash [pnpm]
pnpm add @fleet-sdk/wallet
```

```bash [yarn]
yarn add @fleet-sdk/wallet
```

```bash [bun]
bun add @fleet-sdk/wallet
```

:::

::: danger
Anyone who has a mnemonic or private key controls every box it can unlock. Never commit them to source control, log them, or send them to a browser. Load them from a secret store at runtime, and keep only the minimum balance needed in hot keys. See [Security](/best-practices/security).
:::

## Creating a Mnemonic

A mnemonic is a list of words that encodes a wallet's master secret ([BIP-39](https://github.com/bitcoin/bips/blob/master/bip-0039.mediawiki)). `generateMnemonic()` creates one with a secure random generator:

```ts
import { generateMnemonic, validateMnemonic } from "@fleet-sdk/wallet";

const mnemonic = generateMnemonic(); // 15 words (160 bits) by default
validateMnemonic(mnemonic); // true
```

Pass a strength in bits for a different length: `generateMnemonic(256)` gives 24 words. Word lists for other languages are in `@fleet-sdk/wallet/wordlists`:

```ts
import { spanish } from "@fleet-sdk/wallet/wordlists";

const mnemonicEs = generateMnemonic(160, spanish);
```

## Deriving Keys and Addresses

Ergo wallets derive keys along the path `m/44'/429'/0'/0/i` ([EIP-3](https://github.com/ergoplatform/eips/blob/master/eip-0003.md)), where `i` is the address index. `ErgoHDKey.fromMnemonic()` derives the key at `m/44'/429'/0'/0`, the parent of all addresses. Derive children from it to get the same addresses a wallet shows:

```ts
import { ErgoHDKey } from "@fleet-sdk/wallet";

const parent = await ErgoHDKey.fromMnemonic(mnemonic);

const firstKey = parent.deriveChild(0); // m/44'/429'/0'/0/0
const secondKey = parent.deriveChild(1); // m/44'/429'/0'/0/1

firstKey.address.encode(); // the wallet's first address
```

The key returned by `fromMnemonic()` has an address too, but it isn't one a wallet displays. Use `deriveChild()` for the addresses users see.

Pass `passphrase` if the mnemonic is protected by one, or `path` to derive a different path. `fromMnemonicSync()` does the same synchronously, blocking the thread while the seed is computed.

### Sharing Public Keys Only

A service that only watches addresses, without spending, doesn't need private keys. Export the extended public key and derive addresses from it:

```ts
const watchOnly = ErgoHDKey.fromExtendedKey(parent.extendedPublicKey);

watchOnly.hasPrivateKey(); // false
watchOnly.deriveChild(0).address.encode(); // same as firstKey's address
```

To remove the private key from a key in memory, call `wipePrivateData()`. It wipes that instance only: keys derived from it, and copies you read from `privateKey`, have to be wiped separately.

## Signing a Transaction

Build the transaction as usual, then sign it with a `Prover` and the keys that own its inputs:

```ts
import { OutputBuilder, TransactionBuilder } from "@fleet-sdk/core";
import { Prover } from "@fleet-sdk/wallet";

const unsigned = new TransactionBuilder(height)
  .from(inputs) // boxes owned by firstKey
  .to(new OutputBuilder(1_000_000_000n, "9gNvAv97W71Wm33GoXgSQBFJxinFubKvE6wh2dEhFTSgYEe783j"))
  .sendChangeTo(firstKey.address)
  .payMinFee()
  .build();

const signed = new Prover().signTransaction(unsigned, [firstKey]);
```

The result is a `SignedTransaction` ready for [submission through a provider](/guide/blockchain-providers#submitting-a-signed-transaction). Its `id` equals the unsigned transaction's `id`.

With an array of keys, the prover matches each P2PK input to the key that owns its address, and throws if it can't find one. Inputs guarded by a contract are never matched automatically, even with a single key. Assign those explicitly with a map from input index to key; keys in the `_` array are used for the remaining P2PK inputs:

```ts
new Prover().signTransaction(unsigned, { 0: firstKey, _: [secondKey] });
```

If a contract input needs no signature, map its index to `null` and its proof is left empty.

Before signing, the prover checks that the contents of every input and data input match their `boxId`, and throws if any of them doesn't. A tampered box therefore can't trick you into signing away more than it claims to hold.

### Signing One Input at a Time

When inputs belong to different parties, each party can sign its own with `signInput()`, which takes the input's index and the key:

```ts
const signedInput = new Prover().signInput(unsigned, 0, firstKey);

signedInput.spendingProof; // { proofBytes: "…", extension: {} }
```

Every party must sign the same transaction. Once all inputs are signed, combine them into a `SignedTransaction`. `signInput()` doesn't check that the key can spend the input.

`Prover` only produces proofs for single public keys (`proveDlog`), which covers P2PK boxes and contracts that require one signature. Inputs that need multi-signature or other sigma protocols must be signed elsewhere.

## Signing a Message

To prove control of an address without moving funds, for example to log in to a service, sign a message ([EIP-44](https://github.com/ergoplatform/eips/blob/master/eip-0044.md)):

```ts
import { ErgoMessage } from "@fleet-sdk/core";

const message = ErgoMessage.fromData("Sign in to Corner Coffee at 2026-10-21T12:00:00Z");
const signature = new Prover().signMessage(message, firstKey);
```

The verifier checks the signature against the message and the claimed public key:

```ts
new Prover().verify(message, signature, firstKey.publicKey); // true
```

`message.encode()` produces a short base58 string representing the message's hash, which can be sent and verified instead of the full text. Include a timestamp or a server-issued nonce in the message so a captured signature can't be replayed.

## Next Steps

- [Reading the Blockchain](/guide/blockchain-providers): get boxes to sign and submit the result.
- [Sign on a Server](/cookbook/server-side-signing): the complete back-end flow.
- [`@fleet-sdk/wallet` reference](/api/wallet).
