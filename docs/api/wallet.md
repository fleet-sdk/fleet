---
description: "Mnemonics, `ErgoHDKey`, `Prover`, and word lists."
---

# @fleet-sdk/wallet

Mnemonics, hierarchical deterministic keys, and signing. Guide: [Keys and Signing](/guide/keys-and-signing)

```bash
npm install @fleet-sdk/wallet
```

## Mnemonics

### generateMnemonic()

Generates a BIP-39 mnemonic with a secure random source.

```ts
function generateMnemonic(strength?: number, wordlist?: string[]): string
```

- **strength**: entropy in bits, a multiple of 32 from 128 to 256. Default `160` (15 words).
- **wordlist**: default English. Other lists are in [`@fleet-sdk/wallet/wordlists`](#word-lists).

### validateMnemonic()

Checks a mnemonic's words and checksum.

```ts
function validateMnemonic(mnemonic: string, wordlist?: string[]): boolean
```

## Keys

### ErgoHDKey

A BIP-32 hierarchical deterministic key on secp256k1.

```ts
class ErgoHDKey {
  constructor(keyOrOptions: HDKey | PrivateKeyOptions | PublicKeyOptions);
}
```

The constructor accepts a `@scure/bip32` `HDKey` or key options. Most code uses the static factories.

The key owns copies of the key material you pass in. The source `HDKey` or buffers are left untouched, so wipe them yourself when you no longer need them.

| Property | Type | Description |
| --- | --- | --- |
| `publicKey` | `Uint8Array` | 33-byte compressed public key. |
| `privateKey` | `Uint8Array \| undefined` | 32-byte private key, if present. Each read returns a new copy; wipe it after use. |
| `chainCode` | `Uint8Array \| undefined` | Chain code, if present. |
| `extendedPublicKey` | `string` | Base58check-encoded extended public key (xpub). |
| `extendedPrivateKey` | `string` | Base58check-encoded extended private key. Throws if the key has no private key. |
| `depth` | `number` | Derivation depth. |
| `index` | `number` | Child index. |
| `address` | `ErgoAddress` | The mainnet P2PK address for `publicKey`. |

#### ErgoHDKey.fromMnemonic()

Derives a key from a mnemonic.

```ts
static fromMnemonic(mnemonic: string, options?: FromMnemonicOptions): Promise<ErgoHDKey>
```

- **options.passphrase**: BIP-39 passphrase. Default none.
- **options.path**: derivation path. Default [`ERGO_CHANGE_PATH`](#ergo-change-path) (`m/44'/429'/0'/0`); pass `""` for the master key.

The default path is the parent of the wallet's addresses. Call `deriveChild(0)` for the first address.

**Example**

```ts
import { ErgoHDKey, generateMnemonic } from "@fleet-sdk/wallet";

const parent = await ErgoHDKey.fromMnemonic(generateMnemonic());
const firstAddress = parent.deriveChild(0).address.encode();
```

#### ErgoHDKey.fromMnemonicSync()

Synchronous version of `fromMnemonic()`.

```ts
static fromMnemonicSync(mnemonic: string, options?: FromMnemonicOptions): ErgoHDKey
```

#### ErgoHDKey.fromMasterSeed()

Derives a key from a BIP-39 seed.

```ts
static fromMasterSeed(seed: Uint8Array, path?: string): ErgoHDKey
```

- **path**: default `ERGO_CHANGE_PATH`; `""` returns the master key.

#### ErgoHDKey.fromExtendedKey()

Loads an extended key, public or private, from its base58check or hex encoding.

```ts
static fromExtendedKey(encodedKey: string): ErgoHDKey
```

Passing `PrivateKeyOptions` or `PublicKeyOptions` is **deprecated** and will be removed in 1.0; use the constructor.

#### deriveChild()

Derives a child key. Use indices of `0x80000000` and above for hardened children.

```ts
deriveChild(index: number): ErgoHDKey
```

#### derive()

Derives a key along a path, such as `"m/44'/429'/0'/0/3"`.

```ts
derive(path: string): ErgoHDKey
```

#### wipePrivateData()

Wipes the private key held by this instance and returns the instance as a public-only key. It doesn't reach the `HDKey` or buffers the key was created from, or copies you already read from `privateKey` or `extendedPrivateKey`.

```ts
wipePrivateData(): ErgoHDKey // without privateKey and extendedPrivateKey
```

#### hasPrivateKey()

`true` if the key has a private key. It says nothing about the chain code; use [`isExtended()`](#isextended) for that.

```ts
hasPrivateKey(): boolean // narrows to a key with privateKey
```

#### isNeutered()

`true` if the key has no private key.

```ts
isNeutered(): boolean
```

#### isExtended()

`true` if the key has a chain code, so children can be derived.

```ts
isExtended(): boolean
```

### ERGO_CHANGE_PATH

`"m/44'/429'/0'/0"`. The EIP-3 derivation path whose children are a wallet's addresses.

## Signing

### Prover

Signs transactions and messages with `proveDlog` proofs, and verifies them.

```ts
class Prover implements ISigmaProver {
  constructor();
}
```

#### signTransaction()

Signs every input of a transaction.

```ts
signTransaction(message: UnsignedTransaction, keys: ErgoHDKey[] | KeyMap): SignedTransaction
```

- **message**: an `ErgoUnsignedTransaction` or an EIP-12 transaction object.
- **keys**: an array of keys, or a [`KeyMap`](#keymap) assigning keys to input indices. Keys in an array only sign P2PK inputs, matched by address. Inputs guarded by any other script need an explicit `KeyMap` entry, even when you pass a single key.
- **Returns** the signed transaction, with output box IDs.
- **Throws** if an input has no matching key, a key has no private key, or the contents of any input or data input don't match its `boxId`.

**Example**

```ts
import { OutputBuilder, TransactionBuilder } from "@fleet-sdk/core";
import { ErgoHDKey, Prover } from "@fleet-sdk/wallet";

const key = ErgoHDKey.fromMnemonicSync("…your mnemonic…").deriveChild(0);

const unsigned = new TransactionBuilder(height)
  .from(inputs)
  .to(new OutputBuilder(1_000_000n, "9gNvAv97W71Wm33GoXgSQBFJxinFubKvE6wh2dEhFTSgYEe783j"))
  .sendChangeTo(key.address)
  .payMinFee()
  .build();

const signed = new Prover().signTransaction(unsigned, [key]);
```

#### signInput()

Signs one input of a transaction, for example when different parties sign different inputs.

```ts
signInput(message: UnsignedTransaction, inputIndex: number, key: ErgoHDKey): SignedInput
```

- **inputIndex**: zero-based position of the input in the transaction.
- **key**: the key to sign with. It isn't checked against the input's script.
- **Returns** the input's `boxId` and `spendingProof`.
- **Throws** if there's no input at `inputIndex`, the key has no private key, or the contents of any input or data input don't match its `boxId`.

Related: [Signing One Input at a Time](/guide/keys-and-signing#signing-one-input-at-a-time).

#### signMessage()

Signs an [`ErgoMessage`](/api/core/models#ergomessage).

```ts
signMessage(message: ErgoMessage, key: ErgoHDKey): Uint8Array
```

#### verify()

Verifies a proof against a message and a public key.

```ts
verify(message: Message, proof: ByteInput, publicKey: ErgoHDKey | Uint8Array): boolean
```

- **message**: an `ErgoMessage`, its base58 encoding, raw bytes or hex, an `ErgoUnsignedTransaction`, an unsigned transaction object (minimal or EIP-12), or a signed transaction.
- **Returns** `false` for an invalid proof or public key.

### generateProof()

Signs arbitrary bytes with a key. `Prover` uses it internally.

```ts
function generateProof(message: Uint8Array, key: ErgoHDKey): Uint8Array
```

- **Throws** if the key has no private key.

### ISigmaProver

The interface `Prover` implements.

```ts
interface ISigmaProver {
  signTransaction(unsignedTx: UnsignedTransaction, keys: ErgoHDKey[]): SignedTransaction;
  signInput(unsignedTx: UnsignedTransaction, inputIndex: number, key: ErgoHDKey): SignedInput;
  signMessage(message: ErgoMessage, key: ErgoHDKey): Uint8Array;
  verify(message: Message, proof: Uint8Array, publicKey: ErgoHDKey | Uint8Array): boolean;
}
```

## Types

| Type | Definition |
| --- | --- |
| `FromMnemonicOptions` | `{ passphrase?: string; path?: string }` |
| `HDKeyOptions` | `{ depth?: number; index?: number; parentFingerprint?: number; chainCode?: Uint8Array }` |
| `PrivateKeyOptions` | `HDKeyOptions & { privateKey: Uint8Array }` |
| `PublicKeyOptions` | `HDKeyOptions & { publicKey: Uint8Array }` |
| `UnsignedTransaction` | `EIP12UnsignedTransaction \| ErgoUnsignedTransaction`. Differs from the `UnsignedTransaction` type in `@fleet-sdk/common`. |
| `Message` | `SignedTransaction \| ErgoUnsignedTransaction \| UnsignedTransaction \| ErgoMessage \| ByteInput \| Base58String`, or the minimal `UnsignedTransaction` from `@fleet-sdk/common` |

### KeyMap

Assigns keys to inputs by index. Use `null` for an input that needs no proof; its `proofBytes` is left empty. Keys in `_` are matched to the remaining P2PK inputs by address.

```ts
type KeyMap = Record<number, ErgoHDKey | null> & { _?: ErgoHDKey[] };
```

## Word Lists

`@fleet-sdk/wallet/wordlists` exports BIP-39 word lists for `generateMnemonic()` and `validateMnemonic()`.

```ts
import { japanese } from "@fleet-sdk/wallet/wordlists";
```

| Export | Language |
| --- | --- |
| `english` | English (the default) |
| `japanese` | Japanese |
| `korean` | Korean |
| `spanish` | Spanish |
| `simplifiedChinese` | Simplified Chinese |
| `french` | French |
| `italian` | Italian |
| `portuguese` | Portuguese |
| `czech` | Czech |
