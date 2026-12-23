---
description: "Hash bytes, convert between hex, base58, and other encodings, and generate secure random bytes."
---

# Hashing and Encoding

Ergo identifies boxes and transactions by Blake2b-256 hashes, encodes addresses in base58, and transmits bytes as hex. `@fleet-sdk/crypto` provides these primitives in one small package, built on the audited [`@noble/hashes`](https://github.com/paulmillr/noble-hashes) and [`@scure/base`](https://github.com/paulmillr/scure-base) libraries.

**Assumed knowledge:** what a hash function is, and `Uint8Array`.

You may not need to install it directly: it's a dependency of `@fleet-sdk/core`, which uses it internally. Install it explicitly if you import from it.

## Converting Between Text, Hex, and Bytes

Each coder has an `encode` and a `decode` method. `encode` always turns **bytes into a string**, and `decode` turns a **string into bytes**:

```ts
import { base58, base64, hex, utf8 } from "@fleet-sdk/crypto";

const bytes = utf8.decode("Hello Erg"); // string → bytes
utf8.encode(bytes); // bytes → "Hello Erg"

hex.encode(bytes); // "48656c6c6f20457267"
hex.decode("48656c6c6f20457267"); // back to bytes

base58.encode(bytes);
base64.encode(bytes);
```

`hex.decode()` throws on odd-length or non-hex input. `bigintBE` converts between big-endian bytes and `bigint` values.

## Hashing Data

`blake2b256()` is the hash Ergo uses for box IDs, transaction IDs, and token IDs. `sha256()` is used by EIP-4 NFTs to fingerprint artwork:

```ts
import { blake2b256, sha256 } from "@fleet-sdk/crypto";

const digest = blake2b256(utf8.decode("Hello Erg"));
hex.encode(digest); // 32-byte hash as hex

const artworkHash = sha256(new Uint8Array([0x89, 0x50, 0x4e, 0x47])); // file bytes
```

Hash functions accept a `Uint8Array` or a **hex string**. A plain string is always interpreted as hex, never as text, so convert text with `utf8.decode()` first.

`blake2b()` exposes the full Blake2b function with custom output length, key, salt, and personalization.

## Generating Random Bytes

`randomBytes()` returns cryptographically secure random bytes from the platform's `crypto.getRandomValues`:

```ts
import { randomBytes } from "@fleet-sdk/crypto";

const nonce = hex.encode(randomBytes(16));
```

Use it for nonces and secrets. Never use `Math.random()` for anything security-related.

## Next Steps

- [Babel Fees](/guide/babel-fees): start the plugin guides.
- [`@fleet-sdk/crypto` reference](/api/crypto).
