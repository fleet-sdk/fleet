---
description: "`OutputBuilder`, box value helpers, and register types."
---

# OutputBuilder

`@fleet-sdk/core` · Guides: [Building Transactions](/transaction-building), [Sending and Minting Tokens](/guide/tokens), [Storing Data in Registers](/guide/registers)

## Classes

### OutputBuilder

Describes a transaction output: its value, recipient, tokens, and registers.

```ts
class OutputBuilder {
  constructor(
    value: Amount | BoxValueEstimationCallback,
    recipient: ErgoAddress | ErgoTree | string,
    creationHeight?: number
  );
}
```

- **value**: nanoERG as `bigint` or a numeric string, or a callback such as [`estimateMinBoxValue()`](#estimateminboxvalue) that computes it at build time.
- **recipient**: an `ErgoAddress`, an `ErgoTree`, a base58 address, or an ErgoTree hex string.
- **creationHeight**: optional. If omitted, the transaction builder's height is used.
- **Throws** an `Error` if `value` is zero or negative, and `InvalidAddress` for a base58 address with a bad checksum.

**Example**

```ts
import { OutputBuilder, SAFE_MIN_BOX_VALUE } from "@fleet-sdk/core";
import { SInt } from "@fleet-sdk/serializer";

const output = new OutputBuilder(SAFE_MIN_BOX_VALUE, "9gNvAv97W71Wm33GoXgSQBFJxinFubKvE6wh2dEhFTSgYEe783j")
  .addTokens({ tokenId: "03faf2cb329f2e90d6d23b58d91bbb6c046aa143261cc21f52fbe2824bfcbf04", amount: 100n })
  .setAdditionalRegisters({ R4: SInt(1) });
```

#### Properties

| Property | Type | Description |
| --- | --- | --- |
| `value` | `bigint` | The value. With an estimation callback, computed on each read; throws if no creation height is set yet. |
| `address` | `ErgoAddress` | The recipient. |
| `ergoTree` | `ErgoTreeHex` | The recipient's ErgoTree. |
| `creationHeight` | `number \| undefined` | The creation height, if set. |
| `assets` | `TokensCollection` | The output's tokens. |
| `additionalRegisters` | `NonMandatoryRegisters` | Registers `R4`–`R9` as hex. |
| `minting` | `NewToken<bigint> \| undefined` | The token being minted, if any. |
| `flags` | `TransactionOutputFlags` | Output flags. |

#### OutputBuilder.from()

Creates a builder that copies a box's value, ErgoTree, tokens, and registers. Useful for recreating a contract box with changes.

```ts
static from(box: Box<Amount> | ErgoBoxCandidate | ErgoBox | ErgoUnsignedInput): OutputBuilder
```

#### setValue()

Replaces the value.

```ts
setValue(value: Amount | BoxValueEstimationCallback): OutputBuilder
```

- **Throws** if a fixed value is zero or negative.

#### addTokens()

Adds tokens.

```ts
addTokens(
  tokens: OneOrMore<TokenAmount<Amount>> | TokensCollection,
  options?: { sum?: boolean; index?: number }
): OutputBuilder
```

- **options.sum**: when omitted, or `true` without `index`, amounts of a token already in the output are summed into one entry. Pass `false` to append a separate entry.
- **options.index**: position to insert at. Inserting at a position doesn't sum.
- **Throws** `FleetError` if a token has no `tokenId`, and `MaxTokensOverflow` past 100 distinct entries.

A negative `amount` subtracts from a token already in the output. The total isn't checked here: `build()` drops tokens that total `0` and throws `InsufficientTokenAmount` if a total is negative. To fail as soon as you subtract too much, use `tokens.remove(tokenId, amount)` through [`eject()`](#eject) instead.

#### addNfts()

Adds tokens with amount `1`.

```ts
addNfts(...tokenIds: TokenId[]): OutputBuilder
```

#### mintToken()

Mints a new token in this output. Its ID is set to the first input's box ID when the transaction is built.

```ts
mintToken(token: NewToken<Amount>): OutputBuilder
```

- **token.amount**: total supply in base units. Must be greater than zero.
- **token.name**, **token.description**, **token.decimals**: EIP-4 metadata, written to `R4`, `R5`, and `R6` as UTF-8 if the output has no registers of its own.
- **token.tokenId**: optional. Leave unset; the builder fills it in.
- **Throws** `FleetError` if the output already mints a token, and `RangeError` if the amount is zero or negative.

Related: [Minting a New Token](/guide/tokens#minting-a-new-token).

#### setAdditionalRegisters()

Sets registers `R4`–`R9`. Values are Sigma constants or hex strings. Merges with registers already set; `undefined` values are ignored.

```ts
setAdditionalRegisters(registers: NonMandatoryRegisters<ConstantInput>): OutputBuilder
```

Packing (no gaps) is checked by `build()`, not here.

#### setCreationHeight()

Sets the creation height.

```ts
setCreationHeight(height: number, options?: { replace: boolean }): OutputBuilder
```

- **options.replace**: if `false`, sets the height only when none is set. Defaults to replacing.

#### setFlags()

Merges output flags. Fleet marks change outputs with `{ change: true }`.

```ts
setFlags(flags: Partial<TransactionOutputFlags>): OutputBuilder
```

#### eject()

Calls a function with direct access to the output's `TokensCollection`.

```ts
eject(ejector: (context: { tokens: TokensCollection }) => void): OutputBuilder
```

#### clone()

Returns an independent copy, including the value (or value callback), tokens, minting data, registers, creation height, and flags.

```ts
clone(): OutputBuilder
```

#### estimateSize()

Estimates the serialized size of the output in bytes, including the EIP-4 registers Fleet adds when minting.

```ts
estimateSize(value?: bigint): number
```

- **value**: value used for the estimate, default `SAFE_MIN_BOX_VALUE`.

If no creation height is set, the largest possible one is assumed, so the estimate can be up to 4 bytes larger than the built box, but never smaller because of the height.

#### build()

Builds a box candidate. Called by `TransactionBuilder.build()`; you rarely call it directly.

```ts
build(transactionInputs?: UnsignedInput[] | Box<Amount>[]): ErgoBoxCandidate
```

- **transactionInputs**: required when minting, to determine the token ID from the first input.
- **Throws** `InvalidRegistersPacking` for gaps in the registers, `UndefinedCreationHeight` without a height, `UndefinedMintingContext` when minting without inputs, and `InsufficientTokenAmount` if a token amount is negative.

### ErgoBoxCandidate

A box that isn't part of a transaction yet, returned by [`build()`](#build). Exported as a type only.

| Member | Description |
| --- | --- |
| `value`, `ergoTree`, `creationHeight`, `assets`, `additionalRegisters` | The box fields, with `bigint` amounts. |
| `flags` | The output's `TransactionOutputFlags`, if any. |
| `toBox(transactionId, index)` | Returns an [`ErgoBox`](/api/core/models#ergobox). |
| `toPlainObject()` | Returns a `BoxCandidate<string>`. |

## Functions

### estimateMinBoxValue()

Returns a value callback that computes an output's minimum value from its size at build time.

```ts
function estimateMinBoxValue(valuePerByte?: bigint): BoxValueEstimationCallback
```

- **valuePerByte**: default `BOX_VALUE_PER_BYTE` (360).

**Example**

```ts
import { estimateMinBoxValue } from "@fleet-sdk/core";

const output = new OutputBuilder(estimateMinBoxValue(), "9gNvAv97W71Wm33GoXgSQBFJxinFubKvE6wh2dEhFTSgYEe783j");
```

Related: [Paying the Exact Minimum Box Value](/best-practices/fees#paying-the-exact-minimum-box-value).

## Constants

### BOX_VALUE_PER_BYTE

`360n`. The minimum nanoERG per byte of a box. This is the current mainnet parameter, which miners can change by voting.

### SAFE_MIN_BOX_VALUE

`1_000_000n` (0.001 ERG). A flat value that covers the minimum for small boxes.

## Types

| Type | Definition |
| --- | --- |
| `BoxValueEstimationCallback` | `(outputBuilder: OutputBuilder) => bigint` |
| `TransactionOutputFlags` | `{ change: boolean }` |
| `ConstantInput` | `SConstant \| HexString`. A register or context extension value. |
| `OnlyR4Register<T = HexString>` | Registers with `R4` required. |
| `R4ToR5Registers<T = HexString>` | Registers with `R4` and `R5` required. |
| `R4ToR6Registers<T = HexString>` | Registers with `R4`–`R6` required. |
| `R4ToR7Registers<T = HexString>` | Registers with `R4`–`R7` required. |
| `R4ToR8Registers<T = HexString>` | Registers with `R4`–`R8` required. |
| `R4ToR9Registers<T = HexString>` | Registers with `R4`–`R9` required. |

The `R4To…` types describe boxes whose registers are known to be present, for example `Box<Amount, R4ToR5Registers>`.
