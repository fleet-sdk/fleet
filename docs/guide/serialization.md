---
description: "Encode and decode Sigma constants, boxes, and transactions."
---

# Serializing Sigma Data

Registers, context extensions, and contract constants all hold **Sigma constants**: values tagged with an ErgoScript type and encoded in Ergo's binary format. [Storing Data in Registers](/guide/registers) covers everyday use. This page explains the type system, how to inspect unknown data, and how to serialize whole boxes and transactions.

**Assumed knowledge:** [Storing Data in Registers](/guide/registers).

## Types and Values

Every constant has a **type** (an `SType`) and **data** (a JavaScript value). The constructors play both roles. Called with a value, they create a constant; called without one, they return the type:

```ts
import { SColl, SInt, SLong, SPair } from "@fleet-sdk/serializer";

const answer = SInt(42); // SConstant: type SInt, data 42
answer.type.toString(); // "SInt"
answer.data; // 42

SInt(); // the SInt type itself
SColl(SInt); // a type constructor for Coll[Int]
SPair(SInt, SLong); // a type constructor for (Int, Long)
```

That second role is what makes nested types possible: `SColl(SPair(SInt, SLong), [[1, 2n]])` reads as "a collection of `(Int, Long)` pairs containing `(1, 2)`".

## Converting to and from Bytes

`toHex()` serializes a constant to the hex string used in box JSON. `serialize()` returns the raw bytes:

```ts
SInt(42).toHex(); // "0454"
SInt(42).serialize(); // Uint8Array [4, 84]
```

To read hex or bytes back, use `decode()`. It returns `undefined` instead of throwing if the input is missing, malformed, or truncated, which suits data read from the blockchain:

```ts
import { decode } from "@fleet-sdk/serializer";

const value = decode("0454");
value?.type.toString(); // "SInt"
value?.data; // 42
```

When you know which type to expect, use `decodeAs()`. It returns the data directly, typed to match, or `undefined` if the input is invalid or holds another type:

```ts
import { decodeAs } from "@fleet-sdk/serializer";

decodeAs("0454", SInt); // 42
decodeAs("0454", SLong); // undefined
```

`SConstant.from()` works like `decode()` but throws on invalid input; use it when invalid data is a bug.

## Inspecting Unknown Data

When a register could hold several types, check before using the data. `stypeof()` reads only the type, without decoding the value:

```ts
import { isColl, stypeof } from "@fleet-sdk/serializer";

const type = stypeof("0e03616263");

if (type && isColl(type)) {
  console.log(`A collection of ${type.elementsType}`); // "A collection of SByte"
}
```

`isColl()` and `isTuple()` narrow a type to `SCollType` and `STupleType` for TypeScript. For a yes-or-no check at runtime, the constructors also work with `instanceof`: `type instanceof SLong`, `type instanceof SSigmaProp`.

## Serializing Boxes and Transactions

The serializer also implements Ergo's binary format for boxes and transactions. Most code never needs it, because `ErgoBox` and `ErgoUnsignedTransaction` compute IDs for you, but it's useful when verifying data from untrusted sources or estimating sizes:

```ts
import { computeBoxId, estimateBoxSize } from "@fleet-sdk/serializer";

const [box] = inputs;

computeBoxId(box) === box.boxId; // true for a genuine box

estimateBoxSize(box); // size in bytes, used for minimum box value
```

`deserializeTransaction(bytes)` reads a signed or unsigned transaction from its binary encoding and recomputes its ID and output box IDs. A signed transaction without any proofs, such as one that only spends contracts, looks the same as an unsigned one in binary. If you know which one you have, pass `{ signed: true }` or `{ signed: false }` to get the matching type.

## Writing Custom Binary Formats

`SigmaByteWriter` and `SigmaByteReader` expose the primitives the serializer is built on: VLQ-encoded integers, zig-zag signed integers, length-prefixed arrays, and checksums. Use them to write protocol-specific encodings that follow Ergo's conventions:

```ts
import { SigmaByteReader, SigmaByteWriter } from "@fleet-sdk/serializer";

const bytes = new SigmaByteWriter(64).writeUInt(1_899_676).writeHex("cafe").toBytes();

const reader = new SigmaByteReader(bytes);
reader.readUInt(); // 1899676
reader.readBytes(2); // Uint8Array [202, 254]
```

The writer's constructor takes the maximum buffer size in bytes. Writing past it throws, and so does reading past the end of the input.

## Next Steps

- [Keys and Signing](/guide/keys-and-signing): sign the transactions you serialize.
- [`@fleet-sdk/serializer` reference](/api/serializer).
