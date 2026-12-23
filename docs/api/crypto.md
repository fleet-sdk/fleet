---
description: "Hash functions, byte coders, and secure random bytes."
---

# @fleet-sdk/crypto

Hash functions, byte coders, and secure randomness. Guide: [Hashing and Encoding](/guide/crypto)

```bash
npm install @fleet-sdk/crypto
```

## Hash Functions

All hash functions accept a `Uint8Array` or a hex string. Plain strings are always read as hex.

### blake2b256()

Blake2b with a 32-byte output: the hash used for box, transaction, and token IDs.

```ts
function blake2b256(message: ByteInput, options?: Blake2b256Options): Uint8Array
```

**Example**

```ts
import { blake2b256, hex, utf8 } from "@fleet-sdk/crypto";

hex.encode(blake2b256(utf8.decode("Hello Erg")));
```

### blake2b()

Blake2b with configurable output length.

```ts
function blake2b(message: ByteInput, options?: Blake2bOptions): Uint8Array
```

- **options.dkLen**: output length in bytes (default 64).
- **options.key**, **options.salt**, **options.personalization**: as bytes or hex.

### sha256()

```ts
function sha256(message: ByteInput): Uint8Array
```

### ensureBytes()

Returns the input if it's a `Uint8Array`, or decodes it as hex.

```ts
function ensureBytes(input: ByteInput): Uint8Array
```

## Coders

Each coder's `encode()` converts bytes to a string and `decode()` converts a string to bytes.

### hex

Lower-case hexadecimal. `decode()` accepts either case and throws on odd length or invalid characters.

```ts
const hex: BytesCoder;
```

### utf8

UTF-8 text. `utf8.decode("text")` returns bytes; `utf8.encode(bytes)` returns text.

```ts
const utf8: BytesCoder;
```

### base58

Bitcoin-alphabet base58, as used by Ergo addresses.

```ts
const base58: BytesCoder;
```

### base58check

Base58 with a 4-byte double-SHA-256 checksum, as used by BIP-32 extended keys.

```ts
const base58check: BytesCoder;
```

### base64

Standard base64 with padding.

```ts
const base64: BytesCoder;
```

### bigintBE

Converts between big-endian bytes and `bigint`. Note the direction: `encode()` takes bytes and returns a `bigint`.

```ts
const bigintBE: Coder<Uint8Array, bigint>;
```

## Other Functions

### randomBytes()

Cryptographically secure random bytes, from `crypto.getRandomValues`.

```ts
function randomBytes(bytesLength?: number): Uint8Array
```

- **bytesLength**: default 32.

### validateEcPoint()

Whether bytes are a well-formed secp256k1 point encoding: 33 bytes starting with `0x02` or `0x03`, or 65 bytes starting with `0x04`. It checks the encoding, not that the point is on the curve.

```ts
function validateEcPoint(pointBytes: Uint8Array): boolean
```

## Types

| Type | Definition |
| --- | --- |
| `ByteInput` | `Uint8Array \| HexString` |
| `Coder<F, T>` | `{ encode(decoded: F): T; decode(encoded: T): F }` |
| `BytesCoder` | `Coder<Uint8Array, string>` |
| `Blake2b256Options` | `{ key?: ByteInput; salt?: ByteInput; personalization?: ByteInput }` |
| `Blake2bOptions` | `Blake2b256Options & { dkLen?: number }` |
