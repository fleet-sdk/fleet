# @fleet-sdk/serializer

## 0.13.0-beta.5

### Minor Changes

- 3e7bebc: Return the data directly from `decodeAs()` instead of an `SConstant`, as in `decodeAs(register, SLong) ?? 0n`. Compare the result with `undefined` to check for failures, since `0`, `0n`, and `false` are valid data

## 0.13.0-beta.4

### Minor Changes

- f395089: Find the end of unsized ErgoTrees faster, by skipping constants instead of building their values. Trees with `String` constants are now supported

## 0.13.0-beta.3

### Minor Changes

- 492e6ab: **Behavior change:** Reading an integer or a length past the end of the input now throws instead of returning zero. `SConstant.from()` and box and transaction deserialization throw for such truncated data, and `decode()` returns `undefined`
- 1bec992: Add `computeBoxId()`, which computes the ID of a box from its contents
- 492e6ab: Add `decodeAs()`, which decodes a constant only if it is of the expected type and infers its data type, as in `decodeAs(register, SColl(SLong))`

### Patch Changes

- Updated dependencies [492e6ab]
  - @fleet-sdk/common@0.13.0-beta.3

## 0.13.0-beta.2

### Minor Changes

- 2f7a3f7: Add a `signed` option to `deserializeTransaction()` to choose between signed and unsigned inputs. Without it, a signed transaction with no proofs, such as one that only spends contracts, is returned with unsigned inputs

## 0.13.0-beta.1

### Minor Changes

- f93ecb1: Export `STuple` constructor and `AvlTreeData`, `AvlTreeFlags`, `SConstructor` and `BigIntInput` types

### Patch Changes

- Updated dependencies [f93ecb1]
- Updated dependencies [f93ecb1]
  - @fleet-sdk/common@0.13.0-beta.1

## 0.13.0-beta.0

### Minor Changes

- af58b9b: Support deserializing ErgoTrees without the size flag
- 85386ae: **Behavior change:** require Node.js 22 or later
- db334b0: Support deserializing `Option`, `Option[Coll]`, `Any`, `Context`, `String`, `TypeVar`, `Header`, `PreHeader`, `Global`, `Func` and `UnsignedBigInt` types, and add an optional `firstByte` parameter to `typeSerializer.deserialize()`

### Patch Changes

- 129c247: Reject additional registers with gaps or unexpected keys when serializing or estimating the size of a box
- 129c247: Encode and decode box token and register counts, tuple lengths, and context extension counts and variable IDs as single bytes, matching SigmaState. Out-of-range values are now rejected
- c165482: Fix constant buffer size estimation for collections of non-embeddable types and nested structures larger than 4096 bytes
- c165482: Fix `SColl(SByte, "")` returning a type constructor instead of an empty constant
- 129c247: Deserialize all transaction inputs as signed when at least one of them has a proof
- 129c247: Fix deserialization of nested collections of non-primitive elements encoded with the `0x18` type code
- 9f5f342: Reject `Coll` values whose element type can't be resolved at parse time, matching SigmaState 6.0.7
- c165482: Fix `SSigmaProp` serialization from parsed data, and deserialize non-`ProveDlog` propositions as raw serialized bytes
- 6f02602: Reject out-of-range values instead of silently wrapping them: `SByte` on serialization, `SBigInt` on deserialization, and unsigned 32-bit and 64-bit VLQ integers on both
- c4fdc69: Fix `SigmaByteReader.readBool()` reading non-zero bytes other than `0x01` as `false`
- 962f445: Throw on out-of-bounds reads in `SigmaByteReader` and on writes exceeding the `SigmaByteWriter` capacity, instead of silently truncating data
- 3e82da2: Fix VLQ encoding and decoding of unsigned 32-bit integers at and above 2^31, which were silently corrupted
- 129c247: Fix transaction ID computation when deserializing transactions with non-ascending or repeated context extension keys
- 129c247: Reject unexpected trailing bytes when deserializing transactions
- 8987a14: Improve build outputs
- Updated dependencies [fb4acae]
- Updated dependencies [85386ae]
- Updated dependencies [fb4acae]
- Updated dependencies [ae07531]
- Updated dependencies [67b70cc]
- Updated dependencies [c85087f]
- Updated dependencies [fb4acae]
- Updated dependencies [fb4acae]
- Updated dependencies [fb4acae]
- Updated dependencies [482fe12]
- Updated dependencies [8987a14]
  - @fleet-sdk/common@0.13.0-beta.0
  - @fleet-sdk/crypto@0.13.0-beta.0

## 0.11.0

### Minor Changes

- c175957: Add `SAvlTree` serialization and deserialization

### Patch Changes

- Updated dependencies [fbb4ff0]
  - @fleet-sdk/crypto@0.11.0

## 0.10.0

### Patch Changes

- Updated dependencies [b17af12]
  - @fleet-sdk/common@0.10.0
  - @fleet-sdk/crypto@0.10.0

## 0.9.1

### Patch Changes

- 59018ee: No relevant changes
- Updated dependencies [59018ee]
  - @fleet-sdk/common@0.9.1
  - @fleet-sdk/crypto@0.9.1

## 0.9.0

### Patch Changes

- c558227: Memoize `SConstant` bytes for efficient re-encoding
- ed7e44c: Add `SigmaByteReader#readRemainingBytes` method

## 0.8.5

### Patch Changes

- be6867a: Add `deserializeBox` function
- 3b2a774: Add `deserializeTransaction` function
- 2e627a5: Add `SBox` constant serialization and deserialization.
- Updated dependencies [07bafd5]
  - @fleet-sdk/common@0.8.5
  - @fleet-sdk/crypto@0.8.5

## 0.8.3

### Patch Changes

- 9c04d3c: Add `SignedTransaction` serialization
- Updated dependencies [9c04d3c]
  - @fleet-sdk/common@0.8.3
  - @fleet-sdk/crypto@0.8.3

## 0.8.2

### Patch Changes

- 66d6fc9: Fix `ZigZag` encoding for 32-bit integers
- 1c8541a: Fix signed `SByte` parsing
- Updated dependencies [9a244b5]
- Updated dependencies [1b07c4a]
  - @fleet-sdk/crypto@0.8.2

## 0.8.0

### Patch Changes

- a47a5fd: Fix types for nested `SColl[SBytes]` creation.
- Updated dependencies [36adc61]
- Updated dependencies [b2ce7aa]
  - @fleet-sdk/common@0.8.0
  - @fleet-sdk/crypto@0.8.0

## 0.7.0

### Minor Changes

- 9fceb6f: **🚨 BREAKING CHANGE**: `decode` function now returns `SConstant` instead of data directly
- 62025c4: Introduce `stypeof` utility function

## 0.6.4

### Patch Changes

- Updated dependencies [504974e]
  - @fleet-sdk/common@0.6.4
  - @fleet-sdk/crypto@0.6.4

## 0.5.0

### Patch Changes

- 9dd0b55: Export `SigmaByteWriter` and `SigmaByteReader` classes
- Updated dependencies [6ecfd2e]
  - @fleet-sdk/crypto@0.5.0

## 0.4.1

### Patch Changes

- d6ef248: Fix: export `decode()` function
- Updated dependencies [28e3467]
  - @fleet-sdk/common@0.4.1
  - @fleet-sdk/crypto@0.4.1

## 0.4.0

### Minor Changes

- 0089ed6: Deprecate `parse()` function
- 0089ed6: Add `decode()` function

### Patch Changes

- Updated dependencies [70aea89]
- Updated dependencies [253d37a]
  - @fleet-sdk/crypto@0.4.0

## 0.3.4

### Patch Changes

- 9f02ca0: Fix ESM and CJS modules export
- Updated dependencies [9f02ca0]
  - @fleet-sdk/common@0.3.4
  - @fleet-sdk/crypto@0.3.4

## 0.3.2

### Patch Changes

- Updated dependencies [1d6e259]
- Updated dependencies [1d6e259]
  - @fleet-sdk/common@0.3.2
  - @fleet-sdk/crypto@0.3.2

## 0.2.3

### Patch Changes

- 37cdfdd: Add support for possibly `undefined` values to `parse()` function when in `safe` mode.
- 1e0edd4: Fix missing `types` export in `package.json`
- Updated dependencies [1e0edd4]
- Updated dependencies [65d5b33]
- Updated dependencies [514dcd2]
  - @fleet-sdk/common@0.2.3
  - @fleet-sdk/crypto@0.2.3

## 0.2.2

### Patch Changes

- Updated dependencies [9cbd414]
  - @fleet-sdk/common@0.2.2
  - @fleet-sdk/crypto@0.2.2

## 0.2.1

### Patch Changes

- edf2830: Fix module exporting.
- Updated dependencies [edf2830]
  - @fleet-sdk/common@0.2.1
  - @fleet-sdk/crypto@0.2.1

## 0.2.0

### Minor Changes

- 76d4c3d: Introduce `serializer` package.
- cd877ce: Add embedded `SColl` support.
- cd877ce: Add `SPair` type support.
- e532fb8: Add type string representation.

### Patch Changes

- Updated dependencies [5a79c57]
- Updated dependencies [8a13a29]
- Updated dependencies [a491ab9]
- Updated dependencies [3236dd8]
- Updated dependencies [9bd393b]
- Updated dependencies [2ab9661]
- Updated dependencies [2ab9661]
  - @fleet-sdk/common@0.2.0
  - @fleet-sdk/crypto@0.2.0
