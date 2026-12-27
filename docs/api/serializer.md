---
description: "Sigma types and constants, and box and transaction serialization."
---

# @fleet-sdk/serializer

Sigma types and constants, and Ergo's binary serialization for boxes and transactions. Guides: [Storing Data in Registers](/guide/registers), [Serializing Sigma Data](/guide/serialization)

```bash
npm install @fleet-sdk/serializer
```

## Constants

### SConstant

A typed Sigma value. Create instances with the [type constructors](#type-constructors) rather than this constructor.

```ts
class SConstant<D = unknown, T extends SType = SType> {
  constructor(type: T, data: D);
  static from<D, T extends SType = SType>(bytes: ByteInput | SigmaByteReader): SConstant<D, T>;
  readonly type: T;
  readonly data: D;
  readonly bytes: Uint8Array;
  serialize(): Uint8Array;
  toHex(): string;
  toBytes(): Uint8Array; // deprecated, removed in 1.0: use serialize()
}
```

- `SConstant.from()` throws for empty, malformed, or truncated input; use [`decode()`](#decode) when the input may be invalid.
- `bytes` returns cached bytes for constants read with `from()`, otherwise serializes.

### decode()

Decodes a serialized constant, returning `undefined` for missing, malformed, or truncated input.

```ts
function decode<D = unknown, T extends SType = SType>(value?: ByteInput): SConstant<D, T> | undefined
```

The type parameters aren't checked at runtime. When you know which type to expect, use [`decodeAs()`](#decodeas).

**Example**

```ts
import { decode } from "@fleet-sdk/serializer";

const constant = decode("0580bcc1960b");
constant?.type.toString(); // "SLong"
constant?.data; // 1500000000n, typed as unknown
```

### decodeAs()

Decodes a serialized constant of a known type, returning `undefined` for any other type and for missing, malformed, or truncated input.

```ts
function decodeAs<C extends SConstant>(
  value: ByteInput | undefined,
  type: SConstructor<never, SType, C>
): C | undefined
```

- **type**: the expected type, as a [type constructor](#type-constructors) such as `SLong`, `SColl(SLong)`, or `SPair(SInt, SColl(SByte))`. `SUnit`, `SBox`, `SAvlTree`, and `STuple` aren't accepted, because they always return a constant.

The whole type must match, including nested types, and values are never converted: an `Int` doesn't match `SLong`. Only the type is checked, not the contents, such as the length of a collection. TypeScript infers `data` from `type`.

**Example**

```ts
import { SByte, SColl, SInt, SLong, decodeAs } from "@fleet-sdk/serializer";

decodeAs("0580bcc1960b", SLong)?.data; // 1500000000n
decodeAs("0580bcc1960b", SInt); // undefined
decodeAs("0e04deadbeef", SColl(SByte))?.data; // Uint8Array [222, 173, 190, 239]
```

### stypeof()

Reads only the type of a serialized constant. Returns `undefined` for missing or malformed input.

```ts
function stypeof(value?: ByteInput): SType | undefined
```

### parse()

**Deprecated.** Will be removed in 1.0. Use [`decode()`](#decode). Returns the data only; in `"strict"` mode (default) throws on invalid input, in `"safe"` mode returns `undefined`.

```ts
function parse<T>(constant: ByteInput, mode?: "strict"): T
function parse<T>(constant: ByteInput | undefined, mode: "safe"): T | undefined
```

## Type Constructors

Each constructor called with a value returns an `SConstant`; called without one, it returns the type (and for `SColl` and `SPair`, a type constructor). Constructors also work with `instanceof` against types: `stypeof(hex) instanceof SLong`.

| Constructor | ErgoScript type | Accepts | Decoded `data` |
| --- | --- | --- | --- |
| `SBool(value)` | `Boolean` | `boolean` | `boolean` |
| `SByte(value)` | `Byte` | `number` | `number` |
| `SShort(value)` | `Short` | `number` | `number` |
| `SInt(value)` | `Int` | `number` | `number` |
| `SLong(value)` | `Long` | `bigint \| string` | `bigint` |
| `SBigInt(value)` | `BigInt` | `bigint \| string` | `bigint` |
| `SGroupElement(value)` | `GroupElement` | `Uint8Array \| string` (33-byte point) | `Uint8Array` |
| `SSigmaProp(value)` | `SigmaProp` | `SConstant` of `SGroupElement` | `Uint8Array`: the public key for a single-key proposition (`proveDlog`), or the serialized proposition for any other |
| `SUnit()` | `Unit` | nothing | `undefined` |
| `SColl(type, elements)` | `Coll[T]` | array of `T`; for `SByte`, also `Uint8Array` or hex | array, or `Uint8Array` for bytes |
| `SPair(left, right)` | `(A, B)` | two constants, or two type constructors | `[A, B]` |
| `STuple(...items)` | `(A, B, …)` | two or more constants | `unknown[]` |
| `SBox(value)` | `Box` | a `Box` | `Box<bigint>` |
| `SAvlTree(value)` | `AvlTree` | `AvlTreeData` | `AvlTreeData` |

### SBool

See the table above.

### SByte

See the table above.

### SShort

See the table above.

### SInt

See the table above.

### SLong

See the table above.

### SBigInt

See the table above. 256-bit signed integers.

### SGroupElement

See the table above.

### SSigmaProp

See the table above. Only `proveDlog` propositions (a single group element) are supported.

### SUnit

See the table above.

### SColl

`SColl(SInt, [1, 2, 3])` creates `Coll[Int]`. `SColl(SInt)` without elements is a type constructor for nesting: `SColl(SColl(SByte), [bytesA, bytesB])`.

### SPair

`SPair(SInt(1), SLong(2n))` creates `(Int, Long)`. `SPair(SInt, SLong)` is a type constructor: `SColl(SPair(SInt, SLong), [[1, 2n]])`.

### STuple

`STuple(SInt(1), SLong(2n), SBool(true))` creates `(Int, Long, Boolean)`. Use it for tuples of more than two items; `SPair` keeps the item types. Unlike the other constructors, it always returns a constant, so it can't be used as a type constructor or with `instanceof`. Use [`isTuple()`](#istuple) to check a type.

### SBox

Serializes a full box, for contracts that read boxes from registers.

### SAvlTree

Serializes AVL+ tree metadata (`digest`, `keyLength`, `valueLengthOpt`, and insert/update/remove flags).

**Example**

```ts
import { SByte, SColl, SInt, SLong, SPair } from "@fleet-sdk/serializer";

SInt(42).toHex(); // "0454"
SColl(SByte, "deadbeef").toHex(); // "0e04deadbeef"
SColl(SPair(SInt, SLong), [[1, 2n]]).type.toString(); // "SColl[(SInt, SLong)]"
```

### Constructor Types

| Type | Definition |
| --- | --- |
| `SConstructor<T, S, C>` | `(arg?: T) => S`. A type constructor, such as `SInt` or `SColl(SByte)`, accepted by `SColl`, `SPair`, and `decodeAs()`. `C` is the constant that `decodeAs()` returns for it, `SConstant` by default. |
| `BigIntInput` | `string \| bigint`. Accepted by `SLong` and `SBigInt`. |
| `AvlTreeData` | `AvlTreeFlags & { digest: string; keyLength: number; valueLengthOpt?: number }`. Accepted by `SAvlTree`. |
| `AvlTreeFlags` | `{ insertAllowed: boolean; updateAllowed: boolean; removeAllowed: boolean }` |

## Type Classes

The classes behind the constructors. You rarely construct them directly, but they appear in `SConstant.type` and are useful for `instanceof` checks.

| Class | Code | `toString()` |
| --- | --- | --- |
| `SType` | | Abstract base. Members: `code`, `embeddable`, `coerce(data)`, `toString()`. |
| `SMonomorphicType` | | Abstract base for non-generic types. |
| `SPrimitiveType` | | Abstract base for embeddable primitives. |
| `SGenericType` | | Abstract base for `SCollType`, `STupleType`, and `SOptionType`; exposes `elementsType`. |
| `SBoolType` | `0x01` | `SBool` |
| `SByteType` | `0x02` | `SByte` |
| `SShortType` | `0x03` | `SShort` |
| `SIntType` | `0x04` | `SInt` |
| `SLongType` | `0x05` | `SLong` |
| `SBigIntType` | `0x06` | `SBigInt` |
| `SGroupElementType` | `0x07` | `SGroupElement` |
| `SSigmaPropType` | `0x08` | `SSigmaProp` |
| `SUnsignedBigIntType` | `0x09` | `SUnsignedBigInt` |
| `SAnyType` | `0x61` | `SAny` |
| `SUnitType` | `0x62` | `SUnit` |
| `SBoxType` | `0x63` | `SBox` |
| `SAvlTreeType` | `0x64` | `SAvlTree` |
| `SContextType` | `0x65` | `SContext` |
| `SStringType` | `0x66` | `SString` |
| `STypeVarType` | `0x67` | The type variable's `name`, such as `T` |
| `SHeaderType` | `0x68` | `SHeader` |
| `SPreHeaderType` | `0x69` | `SPreHeader` |
| `SGlobalType` | `0x6a` | `SGlobal` |
| `SFuncType` | `0x70` | `(A, B) => R`; exposes `domain`, `range`, and `tpeParams` |
| `SCollType` | | `SColl[T]`; `elementsType` is the element type |
| `STupleType` | | `(A, B, …)`; `elementsType` is an array of types |
| `SOptionType` | | `SOption[T]`; `elementsType` is the wrapped type |

`SUnsignedBigIntType`, `SAnyType`, `SContextType`, `SStringType`, `STypeVarType`, `SHeaderType`, `SPreHeaderType`, `SGlobalType`, `SFuncType`, and `SOptionType` only describe types. They have no constructor function, and `dataSerializer` can't read or write their values.

### isColl()

Narrows a type to `SCollType`.

```ts
function isColl(type: SType): type is SCollType
```

### isTuple()

Narrows a type to `STupleType`.

```ts
function isTuple(type: SType): type is STupleType
```

## Box and Transaction Serialization

### serializeBox()

Serializes a box or box candidate. The Blake2b-256 hash of a full box's bytes is its ID.

```ts
function serializeBox(
  box: Box<Amount> | BoxCandidate<Amount>,
  writer?: SigmaByteWriter,
  distinctTokenIds?: string[]
): SigmaByteWriter
```

- **distinctTokenIds**: when serializing inside a transaction, tokens are written as indices into this list.

### computeBoxId()

Computes the ID of a box from its contents, ignoring its `boxId` property.

```ts
function computeBoxId(box: Box<Amount>): string
```

### deserializeBox()

```ts
function deserializeBox(input: ByteInput | SigmaByteReader): BoxCandidate<bigint> | Box<bigint>
```

Computes `boxId` from the bytes read. Handles boxes with any ErgoTree, whether or not the tree declares its size.

### deserializeEmbeddedBox()

Reads a box embedded in a transaction, where tokens are indices into the transaction's token list.

```ts
function deserializeEmbeddedBox(
  reader: SigmaByteReader,
  distinctTokenIds: string[],
  transactionId: string,
  index: number
): Box<bigint>
```

### estimateBoxSize()

Estimates the serialized size of a box in bytes, as used for the minimum box value.

```ts
function estimateBoxSize(box: Box<Amount> | BoxCandidate<Amount>, withValue?: Amount): number
```

- **withValue**: estimate as if the box had this value.
- **Throws** if `creationHeight` is undefined.

### serializeTransaction()

Serializes a signed or unsigned transaction. Throws for context extension variable IDs outside 0–127.

```ts
function serializeTransaction(
  transaction: UnsignedTransaction | SignedTransaction,
  options?: SerializeTransactionOptions
): SigmaByteWriter
```

- **options.ergoTreeVersion**: the ErgoTree version of the transaction. Below version 3, every `Upcast` over a constant in a context extension value is written as the constant's bytes, at any depth in the value. A value that does not parse as an extension expression is written unchanged. Version 3 and above, and an omitted option, write the values unchanged.

| Type | Definition |
| --- | --- |
| `SerializeTransactionOptions` | `{ ergoTreeVersion?: number }` |

### deserializeTransaction()

Reads a transaction, computing its ID and output box IDs.

```ts
function deserializeTransaction(input: ByteInput, options: { signed: true }): SignedTransaction
function deserializeTransaction(input: ByteInput, options: { signed: false }): UnsignedTransaction
function deserializeTransaction<T extends UnsignedTransaction | SignedTransaction>(input: ByteInput): T
function deserializeTransaction(
  input: ByteInput,
  options?: DeserializeTransactionOptions
): UnsignedTransaction | SignedTransaction
```

- **options.signed**: `true` returns all inputs as signed, `false` returns them as unsigned and drops any proofs. If omitted, inputs are returned as signed when at least one has a proof. Set it when a signed transaction may only spend contracts, because its bytes can be identical to those of an unsigned one.
- **options.ergoTreeVersion**: the ErgoTree version of the transaction. When set, context extension values framed as expressions are parsed as expressions, and the id hashes each value's below-version-3 stripped form: an `Upcast` over a constant replaced by the constant's bytes. The records keep the unstripped values, so serializing a parsed transaction without the option reproduces its original bytes. Constant-framed values parse the same with or without the option. Expression parsing does not apply the `Coll` element resolvability check that constant parsing enforces: constant parsing throws `Parsing error: Coll element type '...' is not resolvable.` when an element type contains a type variable or a function type with zero, several, or type parameters. When the element type is itself a tuple with any number of items other than two, it is always accepted, whatever it contains.
- **Throws** if bytes are left over after the transaction, or if an extension value is framed as an expression while the option is absent.

| Type | Definition |
| --- | --- |
| `DeserializeTransactionOptions` | `{ signed?: boolean; ergoTreeVersion?: number }` |

### readErgoTree()

Reads one serialized ErgoTree from a reader and returns its original bytes, leaving the cursor right after the tree. It also finds the end of trees that don't declare their size.

```ts
function readErgoTree(reader: SigmaByteReader): Uint8Array
```

- **Returns** a view over the reader's buffer, not a copy. Copy it if the buffer may change.
- **Throws** if a tree without a declared size has more than 4096 constants or can't be parsed.

### dataSerializer

Low-level serializer for constant data of a given type.

```ts
const dataSerializer: {
  serialize(data: unknown, type: SType, writer: SigmaByteWriter): SigmaByteWriter;
  deserialize(type: SType, reader: SigmaByteReader, bypassCollBan?: boolean): unknown;
};
```

- **bypassCollBan**: defaults to `false`. When `true`, it bypasses the `Coll` element resolvability check that constant parsing enforces, the same behavior the `deserializeTransaction()` `options.ergoTreeVersion` expression-framing path uses.

### typeSerializer

Low-level serializer for type descriptors.

```ts
const typeSerializer: {
  serialize(type: SType, writer: SigmaByteWriter): void;
  deserialize(reader: SigmaByteReader, firstByte?: number): SType;
};
```

- **firstByte**: the type code, if you already read it from the reader.

## Byte Readers and Writers

### SigmaByteWriter

Writes Ergo's binary encodings into a fixed-size buffer. Methods return the writer.

```ts
class SigmaByteWriter {
  constructor(length: number); // maximum size in bytes; writing past it throws
  // integer methods throw RangeError for values outside their range
  readonly length: number; // bytes written so far
  write(byte: number): SigmaByteWriter;
  writeBool(value: boolean): SigmaByteWriter;
  writeBytes(bytes: ArrayLike<number>): SigmaByteWriter;
  writeHex(bytesHex: string): SigmaByteWriter;
  writeUInt(value: number): SigmaByteWriter; // VLQ
  writeBigUInt(value: bigint): SigmaByteWriter; // VLQ
  writeI8(value: number): SigmaByteWriter; // single byte, two's complement
  writeI16(value: number): SigmaByteWriter; // zig-zag + VLQ
  writeI32(value: number): SigmaByteWriter; // zig-zag + VLQ
  writeI64(value: bigint): SigmaByteWriter; // zig-zag + VLQ
  writeI256(value: bigint): SigmaByteWriter; // length-prefixed two's complement
  writeBits(bits: ArrayLike<boolean>): SigmaByteWriter;
  writeOption<T>(value: T | undefined, processor: (writer: SigmaByteWriter) => void): SigmaByteWriter;
  writeArray<T>(items: T[], serializer: (writer: SigmaByteWriter, item: T) => void): SigmaByteWriter; // VLQ length
  writeU8PrefixedArray<T>(items: T[], serializer: (writer: SigmaByteWriter, item: T) => void): SigmaByteWriter; // single-byte length, up to 255 items
  writeChecksum(length?: number, hashFn?: (bytes: Uint8Array) => Uint8Array): SigmaByteWriter;
  encode<T>(coder: Coder<Uint8Array, T>): T;
  toBytes(): Uint8Array;
}
```

### SigmaByteReader

Reads Ergo's binary encodings. Each read advances the cursor. Reading past the end throws `RangeError`.

```ts
class SigmaByteReader {
  constructor(bytes: ByteInput);
  readonly bytes: Uint8Array;
  readonly cursor: number;
  readonly isEmpty: boolean; // true when all bytes are read
  readByte(): number;
  readBytes(length: number): Uint8Array;
  readBool(): boolean;
  readBits(length: number): ArrayLike<boolean>;
  readUInt(): number;
  readBigUInt(): bigint;
  readI8(): number;
  readI16(): number;
  readI32(): number;
  readI64(): bigint;
  readI256(): bigint;
  readOption<T>(processor: (reader: SigmaByteReader) => T): T | undefined;
  readRemainingBytes(): Uint8Array;
  readArray<T>(readFn: (reader: SigmaByteReader, index: number) => T): T[]; // VLQ length
  readU8PrefixedArray<T>(readFn: (reader: SigmaByteReader, index: number) => T): T[]; // single-byte length
  peek(count: number, offset?: number): Uint8Array;
  match(bytes: Uint8Array, offset?: number): boolean;
}
```

### estimateVLQSize()

The number of bytes an unsigned integer takes in VLQ encoding.

```ts
function estimateVLQSize(value: number | bigint | string): number
```
