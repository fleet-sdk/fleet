---
description: "`ErgoAddress`, `ErgoTree`, `ErgoBox`, `ErgoUnsignedInput`, `ErgoUnsignedTransaction`, `ErgoMessage`, and collections."
---

# Models

`@fleet-sdk/core`

## Addresses

Guide: [Working with Addresses](/guide/addresses)

### ErgoAddress

An Ergo address, backed by its ErgoTree.

```ts
class ErgoAddress {
  constructor(ergoTree: Uint8Array, network?: Network);
}
```

Prefer the static factories to the constructor. `network` defaults to `Network.Mainnet`.

| Property | Type | Description |
| --- | --- | --- |
| `ergoTree` | `HexString` | The ErgoTree as hex. |
| `network` | `Network` | The network used when encoding. |
| `type` | `AddressType` | `P2PK`, `P2SH`, or `P2S`. |

**Example**

```ts
import { ErgoAddress, Network } from "@fleet-sdk/core";

const address = ErgoAddress.fromBase58("9gNvAv97W71Wm33GoXgSQBFJxinFubKvE6wh2dEhFTSgYEe783j");
address.ergoTree; // "0008cd02f4e68cc2…"
address.encode(Network.Testnet); // the same script as a testnet address
```

#### ErgoAddress.fromBase58()

Parses a base58 address.

```ts
static fromBase58(address: Base58String, unsafe?: boolean): ErgoAddress
```

- **unsafe**: if `true`, skips checksum validation. Default `false`.
- **Throws** `InvalidAddress` if the checksum or public key is invalid, and an `Error` for non-base58 text or an `ADH` (message) address.

#### ErgoAddress.decode()

Same as `fromBase58(address)`.

```ts
static decode(encodedAddress: Base58String): ErgoAddress
```

#### ErgoAddress.decodeUnsafe()

Same as `fromBase58(address, true)`.

```ts
static decodeUnsafe(encodedAddress: Base58String): ErgoAddress
```

#### ErgoAddress.fromErgoTree()

Creates an address from an ErgoTree.

```ts
static fromErgoTree(ergoTree: ByteInput, network?: Network): ErgoAddress
```

#### ErgoAddress.fromPublicKey()

Creates a P2PK address from a compressed (33-byte) or uncompressed (65-byte) public key.

```ts
static fromPublicKey(publicKey: ByteInput, network?: Network): ErgoAddress
```

- **Throws** if the public key isn't a valid EC point encoding.

#### ErgoAddress.fromHash()

Creates a P2SH address from a script hash: the first 24 bytes of a Blake2b-256 hash, or the full 32-byte hash.

```ts
static fromHash(hash: HexString | Uint8Array, network?: Network): ErgoAddress
```

- **Throws** if the hash isn't 24 or 32 bytes.

#### ErgoAddress.getNetworkType()

Reads the network from an encoded address without validating it.

```ts
static getNetworkType(address: Base58String): Network
```

#### ErgoAddress.getAddressType()

Reads the address type from an encoded address without validating it.

```ts
static getAddressType(address: Base58String): AddressType
```

#### ErgoAddress.validate()

**Deprecated.** Will be removed in 1.0. Use [`validateAddress()`](#validateaddress).

```ts
static validate(address: Base58String): boolean
```

#### getPublicKeys()

Returns the public key of a P2PK address, or an empty array for other types.

```ts
getPublicKeys(): Uint8Array[]
```

#### encode()

Encodes the address as base58.

```ts
encode(network?: Network): Base58String
```

- **network**: overrides the address's network.

#### toString()

Same as `encode()`.

```ts
toString(network?: Network): Base58String
```

#### toP2SH()

Encodes the address's script as a P2SH address. Returns the address itself if it's already P2SH.

```ts
toP2SH(network?: Network): Base58String
```

- **Throws** if the script's constants are segregated, because the P2SH hash can't be derived from such a tree. To get a P2SH address for a compiled contract, compile it with `segregateConstants: false`.

Versions before 0.13.0 returned wrong addresses; see [Migration](/migration#p2sh-addresses).

### validateAddress()

Checks a base58 address's network, type, checksum, and content: the public key for P2PK, and the hash length for P2SH.

```ts
function validateAddress(encodedAddress: Base58String): boolean
```

- **Returns** `false` for anything that isn't a valid address, including empty strings, text that isn't base58, and encoded message hashes.

It accepts addresses of both networks. See [Checking an Address Before Using It](/guide/addresses#checking-an-address-before-using-it).

## ErgoTrees

Guide: [Compiling Contracts](/guide/compiling-contracts)

### ErgoTree

A parsed ErgoTree: header, constants, and expression.

```ts
class ErgoTree {
  constructor(input: ByteInput, network?: Network);
}
```

- **input**: the serialized ErgoTree as bytes or hex.
- **network**: used by `toAddress()` and `encode()`. Default mainnet.

| Property | Type | Description |
| --- | --- | --- |
| `bytes` | `Uint8Array` | The serialized tree. |
| `header` | `number` | The header byte. |
| `version` | `number` | ErgoTree version (header bits 0–2). |
| `hasSegregatedConstants` | `boolean` | Whether constants are stored separately. |
| `hasSize` | `boolean` | Whether the header includes the tree size. |
| `constants` | `ReadonlyArray<SConstant>` | Segregated constants, in order. Empty if not segregated. |
| `template` | `Readonly<Uint8Array>` | The expression without segregated constants. Identical for every instance of a contract. |

#### ErgoTree.from()

Creates a tree from a JSON description, such as the output of the `ergoc` compiler, keeping constant names.

```ts
static from(input: JsonCompilerOutput, network?: Network): ErgoTree
```

#### replaceConstant()

Replaces a segregated constant, by position or by name. Modifies the tree and returns it.

```ts
replaceConstant(index: number | string, constant: SConstant): ErgoTree
```

- **index**: the constant's position, or its name for trees created with `ErgoTree.from()`.
- **Throws** if constants aren't segregated, the index or name doesn't exist, or the new constant's type differs.

#### toHex()

```ts
toHex(): HexString
```

#### serialize()

```ts
serialize(): Uint8Array
```

#### toAddress()

```ts
toAddress(network?: Network): ErgoAddress
```

#### encode()

Encodes the tree as a base58 address.

```ts
encode(network?: Network): Base58String
```

### ConstantInfo

```ts
interface ConstantInfo {
  value: string; // serialized constant as hex
  type: string;
  name?: string;
  description?: string;
}
```

### JsonCompilerOutput

```ts
interface JsonCompilerOutput {
  header: string; // hex
  expressionTree: string; // hex
  constants?: ConstantInfo[];
}
```

## Boxes and Inputs

### ErgoBox

A box with computed ID. Transaction outputs are returned as `ErgoBox` instances.

```ts
class ErgoBox<R extends NonMandatoryRegisters = NonMandatoryRegisters> {
  constructor(box: Box<Amount, R> | ErgoBox<R>);
  constructor(candidate: BoxCandidate<Amount, R> | ErgoBoxCandidate<R>, transactionId: string, index: number);
}
```

- **Throws** `FleetError` when given a candidate without `transactionId` and `index`.

| Property | Type | Description |
| --- | --- | --- |
| `boxId` | `string` | The box ID. Computed from the contents for candidates. |
| `value` | `bigint` | Value in nanoERG. |
| `ergoTree` | `string` | The protecting script. |
| `creationHeight` | `number` | |
| `assets` | `TokenAmount<bigint>[]` | |
| `additionalRegisters` | `R` | |
| `transactionId` | `string` | |
| `index` | `number` | Position in the creating transaction's outputs. |
| `change` | `boolean` | `true` for change outputs created by `TransactionBuilder`. |

| Method | Description |
| --- | --- |
| `toPlainObject(type: "minimal" \| "EIP-12")` | `"minimal"` returns `{ boxId }`; `"EIP-12"` returns the full box with string amounts. |
| `toCandidate()` | The underlying box candidate. |
| `isValid()` | Whether `boxId` matches the contents. `false` if the box can't be serialized. |
| `ErgoBox.validate(box)` | Static. Whether a plain box's `boxId` matches its contents. `false` if the box can't be serialized. |

### ErgoUnsignedInput

A transaction input: an `ErgoBox` with a context extension.

```ts
class ErgoUnsignedInput<R extends NonMandatoryRegisters = NonMandatoryRegisters> extends ErgoBox<R> {
  constructor(box: Box<Amount, R> & { extension?: ContextExtension });
}
```

| Member | Description |
| --- | --- |
| `extension` | The context extension, values as hex. Throws `UnresolvedContextExtension` if it has unresolved callbacks. |
| `setContextExtension(extension)` | Merges context variables. Keys are variable IDs; values are Sigma constants, hex, or [callbacks](#contextvarcallback) resolved by `TransactionBuilder.build()`. Returns the input. |
| `resolveContextExtension(context)` | Returns a copy with the callbacks resolved. Throws `FleetError` if a callback doesn't return a value. Called by `TransactionBuilder.build()`. |
| `setContextVars(extension)` | **Deprecated.** Will be removed in 1.0. Use `setContextExtension()`. |
| `toPlainObject(type)` | Like `ErgoBox`, plus `extension`. Throws `UnresolvedContextExtension` if it has unresolved callbacks. |
| `toDataInputPlainObject(type)` | The data input representation. |

**Example**

```ts
import { ErgoUnsignedInput } from "@fleet-sdk/core";
import { SInt } from "@fleet-sdk/serializer";

const [contractBox] = inputs;
const input = new ErgoUnsignedInput(contractBox).setContextExtension({ 0: SInt(1) });
```

Related: [Passing Values to the Contract](/guide/contract-interaction#passing-values-to-the-contract).

### ContextVarCallback

Computes the value of a context variable while the transaction is built, when the order of the outputs is final.

```ts
type ContextVarCallback = (context: ContextVarResolutionContext) => ConstantInput;
```

### ContextVarResolutionContext

The object a `ContextVarCallback` receives.

```ts
type ContextVarResolutionContext = {
  outputIndex: (output: OutputBuilder) => number;
};
```

| Member | Description |
| --- | --- |
| `outputIndex` | Returns the index of an output in the built transaction. Takes the same instance that was added to the builder; if it was added more than once, returns the first index. Throws `NotFoundError` if it isn't in the transaction. |

**Example**

```ts
import { ErgoUnsignedInput, OutputBuilder } from "@fleet-sdk/core";
import { SInt } from "@fleet-sdk/serializer";

const [contractBox] = inputs;
const payment = new OutputBuilder(1_000_000n, changeAddress);
const input = new ErgoUnsignedInput(contractBox).setContextExtension({
  0: (ctx) => SInt(ctx.outputIndex(payment))
});
```

Related: [Pointing at an Output](/guide/contract-interaction#pointing-at-an-output).

## Transactions

### ErgoUnsignedTransaction

An unsigned transaction, returned by `TransactionBuilder.build()`.

```ts
class ErgoUnsignedTransaction {
  constructor(
    inputs: ErgoUnsignedInput[],
    dataInputs: ErgoUnsignedInput[],
    outputs: ErgoBoxCandidate[],
    builder?: TransactionBuilder
  );
}
```

| Property | Type | Description |
| --- | --- | --- |
| `id` | `string` | Transaction ID, computed from the serialized transaction. |
| `inputs` | `ErgoUnsignedInput[]` | Selected inputs, in order. |
| `dataInputs` | `ErgoUnsignedInput[]` | |
| `outputs` | `ErgoBox[]` | Outputs with final box IDs. |
| `change` | `ErgoBox[]` | Change outputs only. |
| `burning` | `BoxSummary` | ERG and tokens in the inputs but not the outputs, excluding a token being minted. |
| `child` | `ErgoUnsignedTransaction \| undefined` | The next transaction in a chain. |

The transaction can't be changed after it's built. `inputs`, `dataInputs`, `outputs`, and `change` return copies, so modifying them doesn't affect it.

#### toEIP12Object()

Returns the transaction in the EIP-12 format browser wallets sign, with full input boxes.

```ts
toEIP12Object(): EIP12UnsignedTransaction
```

#### toPlainObject()

Returns a plain object. Without arguments, inputs contain only `boxId` and `extension`.

```ts
toPlainObject(): UnsignedTransaction
toPlainObject(type: "minimal" | "EIP-12"): UnsignedTransaction | EIP12UnsignedTransaction
```

#### toBytes()

Serializes the transaction.

```ts
toBytes(): Uint8Array
```

#### chain()

Builds a dependent transaction that spends this transaction's change.

```ts
chain(callback: ChainCallback): ErgoUnsignedTransactionChain
```

- **callback**: receives a `TransactionBuilder` preloaded with this transaction's change outputs as inputs, its height, fee, and change address, plus this transaction. Return the builder, a built transaction, or a chain.
- **Throws** `FleetError` if the transaction wasn't created by `TransactionBuilder`.

Related: [Chaining Transactions](/guide/chaining-transactions).

### ErgoUnsignedTransactionChain

The transactions returned by [`chain()`](#chain), in order. Exported as a type only.

| Member | Description |
| --- | --- |
| `first()` | The first `ErgoUnsignedTransaction`. |
| `toArray()` | All transactions, as `ErgoUnsignedTransaction[]`. |
| `toEIP12Object()` | All transactions, as `EIP12UnsignedTransaction[]`. |
| `toPlainObject()` | All transactions, as `UnsignedTransaction[]`. |

### ChainCallback

```ts
type ChainCallback = (
  child: TransactionBuilder,
  parent: ErgoUnsignedTransaction
) => TransactionBuilder | ErgoUnsignedTransaction | ErgoUnsignedTransactionChain;
```

## Messages

Guide: [Signing a Message](/guide/keys-and-signing#signing-a-message)

### ErgoMessage

Arbitrary data prepared for signing under [EIP-44](https://github.com/ergoplatform/eips/blob/master/eip-0044.md). The message is identified by its Blake2b-256 hash, which encodes as a short base58 string.

```ts
class ErgoMessage {
  constructor(options: ErgoMessageOptions);
}
```

- **Throws** if neither `data` nor `hash` is given, or `hash` isn't 32 bytes long.

| Property | Type | Description |
| --- | --- | --- |
| `hash` | `Uint8Array` | Blake2b-256 hash of the data. |
| `type` | `MessageType` | How the data was interpreted. |
| `network` | `Network` | Network used when encoding. |

| Method | Description |
| --- | --- |
| `ErgoMessage.fromData(data, network?)` | Static. Creates a message from data. Strings are treated as binary if they're raw hex of even length, otherwise (including `0x`-prefixed strings) as UTF-8 text; pass a `Uint8Array` to be explicit. Objects are JSON-encoded. |
| `ErgoMessage.decode(encodedHash)` | Static. Parses an encoded hash. The result has no data. Throws for invalid encodings. |
| `ErgoMessage.fromBase58(encodedHash)` | Static. Same as `decode()`. |
| `encode(network?)` / `toString(network?)` | Encodes the hash as base58. |
| `setNetwork(network)` | Changes the network. Returns the message. |
| `getData<T>()` | The original data, decoded according to `type`, or `undefined` for decoded hashes. |
| `serialize()` | A `SigmaByteWriter` holding the bytes that are signed. |
| `verify(message)` | Whether the given data hashes to this message's hash. |

**Example**

```ts
import { ErgoMessage } from "@fleet-sdk/core";

const message = ErgoMessage.fromData({ action: "login", nonce: "6f1b2c" });
message.encode(); // short base58 representation of the hash
message.verify({ action: "login", nonce: "6f1b2c" }); // true
```

### MessageType

```ts
const MessageType = { Hash: 0, Binary: 1, String: 2, Json: 3 } as const;
type MessageType = 0 | 1 | 2 | 3;
```

### Message Option Types

| Type | Definition |
| --- | --- |
| `MessageData` | `Uint8Array \| JsonValue \| JsonObject` |
| `NetworkOptions` | `{ network?: Network }` |
| `ErgoMessageFromDataOptions` | `NetworkOptions & { data: MessageData }` |
| `ErgoMessageFromHashOptions` | `NetworkOptions & { hash: ByteInput }` |
| `ErgoMessageOptions` | `ErgoMessageFromHashOptions \| ErgoMessageFromDataOptions` |

## Collections

The builders store inputs, outputs, and tokens in collections. All extend [`Collection`](/api/common#collection), so they support `length`, `isEmpty`, `at()`, `add()`, `toArray()`, `reduce()`, and iteration with `for…of`.

### InputsCollection

Collection of `ErgoUnsignedInput`, accepting plain boxes.

```ts
class InputsCollection extends Collection<ErgoUnsignedInput, Box<Amount>> {
  constructor(boxes?: OneOrMore<Box<Amount>>);
  remove(boxIdOrIndex: BoxId | number): number;
}
```

- `add()` throws `DuplicateInputError` for a box already in the collection.
- `remove()` throws `NotFoundError` for an unknown box ID and `RangeError` for an out-of-range index.

### OutputsCollection

Collection of `OutputBuilder`.

```ts
class OutputsCollection extends Collection<OutputBuilder, OutputBuilder> {
  constructor(outputs?: OneOrMore<OutputBuilder>);
  remove(outputOrIndex: OutputBuilder | number): number;
  clone(): OutputsCollection;
  sum(basis?: SelectionTarget | BoxSummary): BoxSummary;
}
```

- `sum()` totals the ERG and tokens of all outputs, plus `basis` if given.

### TokensCollection

Collection of tokens in an output, with support for one minting token.

```ts
class TokensCollection extends Collection<OutputToken<bigint>, OutputToken> {
  constructor(tokens?: OneOrMore<TokenAmount<Amount>>, options?: TokenAddOptions);
  readonly minting: NewToken<bigint> | undefined;
  add(items: OneOrMore<TokenAmount<Amount>>, options?: TokenAddOptions): number;
  mint(token: NewToken<Amount>): number;
  remove(tokenIdOrIndex: TokenId | number, amount?: Amount): number;
  contains(tokenId: string): boolean;
  toArray(mintingTokenId?: string): TokenAmount<bigint>[];
}
```

- `add()` sums amounts of existing tokens unless `options.sum` is `false` or `options.index` is set. Throws `FleetError` without a `tokenId` and `MaxTokensOverflow` past `MAX_TOKENS_PER_BOX` entries.
- `mint()` throws `FleetError` if a token is already being minted.
- `remove()` with an `amount` subtracts it, removing the entry if it reaches zero. Throws `InsufficientTokenAmount` if `amount` exceeds the balance, and `NotFoundError` for an unknown token.
- `toArray()` throws `UndefinedMintingContext` when minting and no `mintingTokenId` is given.

### MAX_TOKENS_PER_BOX

`100`. The maximum distinct tokens Fleet allows in one output.

### Collection Types

| Type | Definition |
| --- | --- |
| `OutputToken<T extends Amount = Amount>` | `{ tokenId?: TokenId; amount: T }`. `tokenId` is unset for a token being minted. |
| `TokenAddOptions` | `CollectionAddOptions & { sum?: boolean }` |
