---
description: "Write typed values to registers `R4` to `R9`, and read them back safely."
---

# Storing Data in Registers

Boxes can carry up to six typed values in registers `R4` to `R9`. Contracts read them to make decisions, and applications use them to store state on-chain. This page shows how to write and read register values with `@fleet-sdk/serializer`.

**Assumed knowledge:** [Building Transactions](/transaction-building) and [Registers](/ergo/boxes#registers).

::: code-group

```bash [npm]
npm install @fleet-sdk/serializer
```

```bash [pnpm]
pnpm add @fleet-sdk/serializer
```

```bash [yarn]
yarn add @fleet-sdk/serializer
```

```bash [bun]
bun add @fleet-sdk/serializer
```

:::

## Writing a Value to a Register

Imagine a box that represents an order. A contract needs to know the order number and the price. Registers don't hold JavaScript values; they hold *Sigma constants*, values tagged with an ErgoScript type and serialized to bytes. Create them with the type constructors and attach them with `setAdditionalRegisters()`:

```ts{6,7}
import { OutputBuilder, SAFE_MIN_BOX_VALUE } from "@fleet-sdk/core";
import { SInt, SLong } from "@fleet-sdk/serializer";

const order = new OutputBuilder(SAFE_MIN_BOX_VALUE, "9gNvAv97W71Wm33GoXgSQBFJxinFubKvE6wh2dEhFTSgYEe783j")
  .setAdditionalRegisters({
    R4: SInt(17), // order number, an ErgoScript Int
    R5: SLong(2_500_000_000n) // price in nanoERG, an ErgoScript Long
  });
```

The contract can now read them as `SELF.R4[Int]` and `SELF.R5[Long]`. The type must match: reading `R5` as `Int` fails during validation.

`setAdditionalRegisters()` also accepts values that are already serialized as hex strings, which is useful when you copy registers from an existing box.

### Choosing the Right Type

Pick the constructor that matches the type the contract expects:

| ErgoScript type | Constructor | Example |
| --- | --- | --- |
| `Boolean` | `SBool` | `SBool(true)` |
| `Byte` | `SByte` | `SByte(1)` |
| `Short` | `SShort` | `SShort(7)` |
| `Int` | `SInt` | `SInt(42)` |
| `Long` | `SLong` | `SLong(1_500_000_000n)` |
| `BigInt` | `SBigInt` | `SBigInt("123456789012345678901234567890")` |
| `GroupElement` | `SGroupElement` | `SGroupElement(publicKeyBytes)` |
| `SigmaProp` | `SSigmaProp` | `SSigmaProp(SGroupElement(publicKeyBytes))` |
| `Coll[Byte]` | `SColl(SByte, …)` | `SColl(SByte, "deadbeef")` |
| `Coll[T]` | `SColl(T, …)` | `SColl(SInt, [1, 2, 3])` |
| `(A, B)` | `SPair` | `SPair(SInt(1), SLong(2n))` |
| `(A, B, C, …)` | `STuple` | `STuple(SInt(1), SLong(2n), SBool(true))` |
| `Unit` | `SUnit` | `SUnit()` |

`SInt`, `SShort`, and `SByte` take JavaScript numbers. `SLong` and `SBigInt` take a `bigint` or a numeric string, because 64-bit and larger integers don't fit in a `number`.

## Storing Text and Binary Data

ErgoScript has no string type. Text is stored as UTF-8 bytes in a `Coll[Byte]`. Use `utf8.decode()` from `@fleet-sdk/crypto` to turn a string into bytes:

```ts
import { utf8 } from "@fleet-sdk/crypto";
import { SByte, SColl } from "@fleet-sdk/serializer";

const memo = SColl(SByte, utf8.decode("Invoice #2024-117"));
```

The naming follows the coder's point of view: `utf8.decode(text)` returns bytes, and `utf8.encode(bytes)` returns text.

A `Coll[Byte]` also accepts a hex string directly, which is how you store hashes, token IDs, or box IDs:

```ts
const tokenIdBytes = SColl(SByte, "03faf2cb329f2e90d6d23b58d91bbb6c046aa143261cc21f52fbe2824bfcbf04");
```

## Storing an Owner's Public Key

Contracts often store who may act on a box. To store a P2PK address's public key as a `SigmaProp`, which a contract can use directly as a spending condition:

```ts
import { ErgoAddress } from "@fleet-sdk/core";
import { SGroupElement, SSigmaProp } from "@fleet-sdk/serializer";

const seller = ErgoAddress.fromBase58("9iPgSVU3yrRnTxtJC6hYA7bS5mMqZtjeJHrT3fNdLV7JZVpY5By");
const [publicKey] = seller.getPublicKeys();

const sellerProp = SSigmaProp(SGroupElement(publicKey));
```

## Combining Values

When six registers aren't enough, or values belong together, combine them into collections and pairs:

```ts
import { SPair } from "@fleet-sdk/serializer";

// Coll[(Coll[Byte], Long)]: a list of item names with prices
const priceList = SColl(SPair(SColl(SByte), SLong), [
  [utf8.decode("espresso"), 3_000_000n],
  [utf8.decode("latte"), 4_500_000n]
]);
```

When `SColl` and `SPair` receive constructors instead of values (`SColl(SByte)`, `SPair(SColl(SByte), SLong)`), they describe a type, which is how you build nested types.

## Reading a Register Value

To read a register from a box, pass its hex string and the type you expect to `decodeAs()`. It returns the value, or `undefined` if the register is empty, isn't a valid constant, or holds another type:

```ts
import { decodeAs } from "@fleet-sdk/serializer";

const [box] = inputs;
const price = decodeAs(box.additionalRegisters.R5, SLong);

if (price !== undefined) {
  console.log(`Price: ${price} nanoERG`); // price is a bigint
}
```

Compare with `undefined` instead of writing `if (price)`, which would also skip the valid values `0`, `0n`, and `false`.

Describe nested types the same way you do when writing them. This reads the price list from [Combining Values](#combining-values):

```ts
const [box] = inputs;
const prices = decodeAs(box.additionalRegisters.R4, SColl(SPair(SColl(SByte), SLong)));

for (const [name, amount] of prices ?? []) {
  console.log(`${utf8.encode(name)}: ${amount} nanoERG`);
}
```

Decoded values use these JavaScript types:

| ErgoScript type | JavaScript type |
| --- | --- |
| `Boolean` | `boolean` |
| `Byte`, `Short`, `Int` | `number` |
| `Long`, `BigInt` | `bigint` |
| `Coll[Byte]`, `GroupElement`, `SigmaProp` | `Uint8Array` |
| `Coll[T]` | array of `T` |
| `(A, B)` | `[A, B]` |

The whole type must match, and nothing is converted: an `Int` register read as `SLong` gives `undefined`. `decodeAs()` checks the type only, not the contents. If you expect a 32-byte token ID, for example, check the length of the `Uint8Array` yourself.

When you don't know the type in advance, use `decode()`, which accepts any constant, or `stypeof()`, which reads the type without decoding the value. See [Inspecting Unknown Data](/guide/serialization#inspecting-unknown-data).

Decoded text needs the reverse conversion:

<!-- no-typecheck -->
```ts
const memo = decodeAs(box.additionalRegisters.R4, SColl(SByte));
const memoText = memo ? utf8.encode(memo) : undefined;
```

## Caveats

- **Registers must be densely packed.** Setting `R6` without `R4` and `R5` makes `build()` throw `InvalidRegistersPacking`.
- **Register data counts toward the box size,** which raises its [minimum value](/ergo/transactions#minimum-box-value).
- **Setting any register on a minting output disables Fleet's automatic EIP-4 metadata.** See [Minting a New Token](/guide/tokens#minting-a-new-token).

## Next Steps

- [Working with Addresses](/guide/addresses): convert between addresses, ErgoTrees, and public keys.
- [Serializing Sigma Data](/guide/serialization): the type system and binary formats in depth.
- [Store and Read Register Data](/cookbook/register-data): a complete example.
