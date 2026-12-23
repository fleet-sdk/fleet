---
description: "Error classes, constants, re-exports, and deprecated exports."
---

# Errors and Constants

`@fleet-sdk/core` · Guide: [Handling Errors](/best-practices/error-handling)

## Errors

All core errors extend [`FleetError`](/api/common#fleeterror), and their `name` is the class name. Identify them with `instanceof`, since minifiers can change class names.

### InsufficientInputs

The inputs can't cover the selection target.

```ts
class InsufficientInputs extends FleetError {
  readonly unreached: { nanoErgs?: bigint; tokens?: { tokenId: string; amount?: bigint }[] };
}
```

- **unreached**: what's missing. `nanoErgs` is set if ERG is short; `tokens` lists each short token with the missing amount.

Thrown by `TransactionBuilder.build()` and `BoxSelector.select()`.

**Example**

```ts
import { InsufficientInputs, OutputBuilder, TransactionBuilder } from "@fleet-sdk/core";

try {
  new TransactionBuilder(height)
    .from(inputs)
    .to(new OutputBuilder(1_000_000_000_000n, "9gNvAv97W71Wm33GoXgSQBFJxinFubKvE6wh2dEhFTSgYEe783j"))
    .sendChangeTo(changeAddress)
    .payMinFee()
    .build();
} catch (error) {
  if (error instanceof InsufficientInputs) console.log(error.unreached.nanoErgs);
}
```

### NotAllowedTokenBurning

The transaction would burn tokens that weren't declared with `burnTokens()`, and burning isn't allowed. Also thrown when a plugin calls `burnTokens()` without permission.

### NonStandardizedMinting

A token minted in this transaction appears in more than one output. Thrown by `TransactionBuilder.build()`.

### MalformedTransaction

The transaction breaks a protocol rule: no inputs or outputs, more than one token minted, or ERG burned. The message starts with `Malformed transaction:`.

```ts
class MalformedTransaction extends FleetError {
  constructor(message: string);
}
```

### InvalidInput

A selected input's `boxId` doesn't match its contents.

```ts
class InvalidInput extends FleetError {
  constructor(boxId: string);
}
```

### InvalidAddress

A base58 address failed validation: a bad checksum or public key, an unknown network or address type, or a P2SH hash of the wrong length.

```ts
class InvalidAddress extends FleetError {
  constructor(address: string);
}
```

### InvalidRegistersPacking

An output's registers have a gap, such as `R6` set without `R5`.

### DuplicateInputError

A box was added to an inputs collection twice.

```ts
class DuplicateInputError extends FleetError {
  constructor(boxId: string);
}
```

### DuplicateInputSelectionError

A selection strategy returned the same box more than once.

### MaxTokensOverflow

More than `MAX_TOKENS_PER_BOX` (100) distinct tokens were added to one output.

### InsufficientBoxValue

An output holds less than the [minimum value](/ergo/transactions#minimum-box-value) for its size. Thrown when building, and by `MockChain` when executing.

```ts
class InsufficientBoxValue extends FleetError {
  readonly index: number;
  readonly value: bigint;
  readonly minValue: bigint;
  constructor(index: number, value: bigint, minValue: bigint);
}
```

### InsufficientTokenAmount

`TokensCollection.remove()` was asked to subtract more of a token than the collection holds, or an output was built with a negative token amount.

### NotFoundError

An item to remove isn't in a collection, or a [context extension callback](/api/core/models#contextvarcallback) asked for the index of an output that isn't in the transaction.

### UndefinedCreationHeight

An output was built without a creation height.

### UndefinedMintingContext

An output that mints a token was built without the transaction inputs needed to determine the token ID.

### UnresolvedContextExtension

An input was read or serialized while its context extension had [callbacks](/api/core/models#contextvarcallback) not yet resolved by `TransactionBuilder.build()`. Read the inputs of the built transaction instead.

```ts
class UnresolvedContextExtension extends FleetError {
  constructor(boxId: string, keys: string[]);
}
```

## Re-Exported from `@fleet-sdk/common`

These are re-exported for convenience and are identical to the `@fleet-sdk/common` exports.

| Export | Kind | Reference |
| --- | --- | --- |
| `Network` | enum | [`Network`](/api/common#network) |
| `AddressType` | enum | [`AddressType`](/api/common#addresstype) |
| `RECOMMENDED_MIN_FEE_VALUE` | constant | [`RECOMMENDED_MIN_FEE_VALUE`](/api/common#recommended-min-fee-value) |
| `FEE_CONTRACT` | constant | [`FEE_CONTRACT`](/api/common#fee-contract) |
| `Box` | type | [`Box`](/api/common#box-types) |
| `Amount` | type | [`Amount`](/api/common#primitive-types) |
| `TokenAmount` | type | [`TokenAmount`](/api/common#token-types) |

## Deprecated Exports

These serializer exports remain in `@fleet-sdk/core` for backward compatibility and will be removed from core in 1.0. Import them from [`@fleet-sdk/serializer`](/api/serializer) instead. See [Migration](/migration#register-constants-from-fleet-sdk-core).

| Export | Replacement |
| --- | --- |
| `SConstant` | A function that returns `constant.toHex()`. Call `toHex()` on the constant instead. Not the same as the serializer's `SConstant` class. |
| `SParse` | A function that returns `SConstant.from(bytes).data`. Use [`decode()`](/api/serializer#decode). |
| `SBigInt` | [`SBigInt`](/api/serializer#type-constructors) |
| `SBool` | [`SBool`](/api/serializer#type-constructors) |
| `SByte` | [`SByte`](/api/serializer#type-constructors) |
| `SColl` | [`SColl`](/api/serializer#type-constructors) |
| `SCollType` | [`SCollType`](/api/serializer#type-classes) |
| `SGroupElement` | [`SGroupElement`](/api/serializer#type-constructors) |
| `SInt` | [`SInt`](/api/serializer#type-constructors) |
| `SLong` | [`SLong`](/api/serializer#type-constructors) |
| `SShort` | [`SShort`](/api/serializer#type-constructors) |
| `SSigmaProp` | [`SSigmaProp`](/api/serializer#type-constructors) |
| `SType` | [`SType`](/api/serializer#type-classes) |
| `SUnit` | [`SUnit`](/api/serializer#type-constructors) |
