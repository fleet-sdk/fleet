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

| Property | Type | Description |
| --- | --- | --- |
| `publicKey` | `Uint8Array` | 33-byte compressed public key. |
| `privateKey` | `Uint8Array \| undefined` | 32-byte private key, if present. |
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

Passing `PrivateKeyOptions` or `PublicKeyOptions` is **deprecated**; use the constructor.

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

Removes the private key from this instance and returns it as a public-only key.

```ts
wipePrivateData(): ErgoHDKey // without privateKey and extendedPrivateKey
```

#### hasPrivateKey()

```ts
hasPrivateKey(): boolean // narrows to a key with privateKey and chainCode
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
- **keys**: an array of keys, or a [`KeyMap`](#keymap) assigning keys to input indices. With one key, it signs every input. With several, each input gets the key whose public key appears in the input's ErgoTree or registers.
- **Returns** the signed transaction, with output box IDs.
- **Throws** if no key matches an input, or a key has no private key.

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

- **message**: an `ErgoMessage`, its base58 encoding, raw bytes or hex, an `ErgoUnsignedTransaction`, an EIP-12 transaction, or a signed transaction.
- **Throws** `FleetError` for an invalid public key.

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
| `Message` | `SignedTransaction \| ErgoUnsignedTransaction \| UnsignedTransaction \| ErgoMessage \| ByteInput \| Base58String` |

### KeyMap

Assigns keys to inputs by index. Keys in `_` are matched to the remaining inputs by public key.

```ts
type KeyMap = Record<number, ErgoHDKey> & { _?: ErgoHDKey[] };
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
