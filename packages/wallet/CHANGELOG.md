# @fleet-sdk/wallet

## 0.13.0-beta.3

### Patch Changes

- 492e6ab: Fix `Prover` failing for an `ErgoUnsignedTransaction` or `ErgoMessage` created by another loaded copy of `@fleet-sdk/core`
- Updated dependencies [492e6ab]
- Updated dependencies [492e6ab]
- Updated dependencies [492e6ab]
- Updated dependencies [492e6ab]
- Updated dependencies [492e6ab]
- Updated dependencies [1bec992]
- Updated dependencies [492e6ab]
- Updated dependencies [492e6ab]
  - @fleet-sdk/core@0.13.0-beta.3
  - @fleet-sdk/serializer@0.13.0-beta.3
  - @fleet-sdk/common@0.13.0-beta.3

## 0.13.0-beta.2

### Patch Changes

- 2f7a3f7: Fix `ErgoHDKey#isNeutered()` narrowing the key to `never` when it returns `false`. It now returns a plain `boolean`
- Updated dependencies [2f7a3f7]
- Updated dependencies [2f7a3f7]
  - @fleet-sdk/core@0.13.0-beta.2
  - @fleet-sdk/serializer@0.13.0-beta.2

## 0.13.0-beta.0

### Minor Changes

- 85386ae: **Behavior change:** require Node.js 22 or later
- 5eb5554: Allow `null` entries in the `KeyMap` of `Prover.signTransaction()` for inputs that need no proof, leaving them with empty `proofBytes`
- 5eb5554: **Behavior change:** restrict the automatic key lookup of `Prover.signTransaction()` to P2PK inputs. Inputs guarded by any other script now require an explicit `KeyMap` entry by input index, even when a single key is provided
- 5eb5554: **Behavior change:** validate the contents of all inputs and data inputs against their `boxId` in `Prover.signTransaction()` and `Prover.signInput()`. Signing now throws if any of them doesn't match
- a4e5179: Add `Prover.signInput()` to sign transaction inputs individually
- 4c2ff15: **Behavior change:** `ErgoHDKey` now owns its key material and wipes temporary private key copies after use. `wipePrivateData()` no longer wipes the source `HDKey`, which must be wiped separately, and `hasPrivateKey()` no longer implies that `chainCode` is present, use `isExtended()` for that

### Patch Changes

- 144ce49: Bump `@noble/curves`, `@scure/bip32` and `@scure/bip39` to `v2`
- 5eb5554: Accept plain unsigned transactions in the `Message` type of `Prover.verify`
- 8987a14: Improve build outputs
- Updated dependencies [129c247]
- Updated dependencies [129c247]
- Updated dependencies [c165482]
- Updated dependencies [acb4e76]
- Updated dependencies [fb4acae]
- Updated dependencies [129c247]
- Updated dependencies [c165482]
- Updated dependencies [e466ffd]
- Updated dependencies [e466ffd]
- Updated dependencies [fb4acae]
- Updated dependencies [af58b9b]
- Updated dependencies [85386ae]
- Updated dependencies [fb4acae]
- Updated dependencies [5eb5554]
- Updated dependencies [e466ffd]
- Updated dependencies [e466ffd]
- Updated dependencies [129c247]
- Updated dependencies [129c247]
- Updated dependencies [db334b0]
- Updated dependencies [470b8e9]
- Updated dependencies [e466ffd]
- Updated dependencies [e466ffd]
- Updated dependencies [129c247]
- Updated dependencies [9f5f342]
- Updated dependencies [c165482]
- Updated dependencies [fb4acae]
- Updated dependencies [fb4acae]
- Updated dependencies [ae07531]
- Updated dependencies [6f02602]
- Updated dependencies [c4fdc69]
- Updated dependencies [67b70cc]
- Updated dependencies [c85087f]
- Updated dependencies [0410725]
- Updated dependencies [962f445]
- Updated dependencies [3e82da2]
- Updated dependencies [129c247]
- Updated dependencies [129c247]
- Updated dependencies [e466ffd]
- Updated dependencies [fb4acae]
- Updated dependencies [fb4acae]
- Updated dependencies [fb4acae]
- Updated dependencies [482fe12]
- Updated dependencies [8987a14]
- Updated dependencies [e466ffd]
  - @fleet-sdk/serializer@0.13.0-beta.0
  - @fleet-sdk/core@0.13.0-beta.0
  - @fleet-sdk/common@0.13.0-beta.0
  - @fleet-sdk/crypto@0.13.0-beta.0

## 0.12.0

### Patch Changes

- Updated dependencies [4f3bdff]
- Updated dependencies [4f3bdff]
  - @fleet-sdk/core@0.12.0

## 0.11.0

### Patch Changes

- fbb4ff0: Bump dependencies
- Updated dependencies [fbb4ff0]
- Updated dependencies [c175957]
  - @fleet-sdk/crypto@0.11.0
  - @fleet-sdk/serializer@0.11.0
  - @fleet-sdk/core@0.11.0

## 0.10.0

### Patch Changes

- Updated dependencies [b17af12]
- Updated dependencies [5125398]
- Updated dependencies [fd4ffd7]
- Updated dependencies [799fff2]
  - @fleet-sdk/common@0.10.0
  - @fleet-sdk/core@0.10.0
  - @fleet-sdk/crypto@0.10.0
  - @fleet-sdk/serializer@0.10.0

## 0.9.1

### Patch Changes

- Updated dependencies [59018ee]
  - @fleet-sdk/common@0.9.1
  - @fleet-sdk/serializer@0.9.1
  - @fleet-sdk/core@0.9.1
  - @fleet-sdk/crypto@0.9.1

## 0.9.0

### Patch Changes

- Updated dependencies [c558227]
- Updated dependencies [eeb2f66]
- Updated dependencies [eeb2f66]
- Updated dependencies [ed7e44c]
- Updated dependencies [a33850a]
  - @fleet-sdk/serializer@0.9.0
  - @fleet-sdk/core@0.9.0

## 0.8.5

### Patch Changes

- Updated dependencies [be6867a]
- Updated dependencies [3b2a774]
- Updated dependencies [07bafd5]
- Updated dependencies [2e627a5]
  - @fleet-sdk/serializer@0.8.5
  - @fleet-sdk/common@0.8.5
  - @fleet-sdk/core@0.8.5
  - @fleet-sdk/crypto@0.8.5

## 0.8.3

### Patch Changes

- 9c04d3c: Add `SignedTransaction` serialization
- Updated dependencies [9c04d3c]
  - @fleet-sdk/serializer@0.8.3
  - @fleet-sdk/common@0.8.3
  - @fleet-sdk/core@0.8.3
  - @fleet-sdk/crypto@0.8.3

## 0.8.2

### Patch Changes

- 1b07c4a: Bump dependencies
- Updated dependencies [66d6fc9]
- Updated dependencies [9a244b5]
- Updated dependencies [1c8541a]
- Updated dependencies [1b07c4a]
  - @fleet-sdk/serializer@0.8.2
  - @fleet-sdk/crypto@0.8.2
  - @fleet-sdk/core@0.8.2

## 0.8.1

### Patch Changes

- Updated dependencies [c0a3d35]
- Updated dependencies [c0a3d35]
  - @fleet-sdk/core@0.8.1

## 0.8.0

### Patch Changes

- b2ce7aa: Upgrade external dependencies
- Updated dependencies [9f8b5ee]
- Updated dependencies [a47a5fd]
- Updated dependencies [36adc61]
- Updated dependencies [b2ce7aa]
  - @fleet-sdk/core@0.8.0
  - @fleet-sdk/serializer@0.8.0
  - @fleet-sdk/common@0.8.0
  - @fleet-sdk/crypto@0.8.0

## 0.7.0

### Patch Changes

- Updated dependencies [a08a573]
- Updated dependencies [9fceb6f]
- Updated dependencies [62025c4]
  - @fleet-sdk/core@0.7.0
  - @fleet-sdk/serializer@0.7.0

## 0.6.4

### Patch Changes

- Updated dependencies [504974e]
  - @fleet-sdk/common@0.6.4
  - @fleet-sdk/core@0.6.4
  - @fleet-sdk/crypto@0.6.4
  - @fleet-sdk/serializer@0.6.4

## 0.6.1

### Patch Changes

- Updated dependencies [ece573c]
  - @fleet-sdk/core@0.6.1

## 0.5.0

### Minor Changes

- 07a31d0: Add EIP-44 signing and verification protocol

### Patch Changes

- 9fdcc12: Export `english`, `portuguese`, `simplifiedChinese`, `traditionalChinese`, `czech`, `french`, `italian`, `japanese`, `korean`, and `spanish` wordlists
- 9fdcc12: Add custom wordlist support for mnemonic generation
- Updated dependencies [9dd0b55]
- Updated dependencies [6ecfd2e]
- Updated dependencies [8f14d37]
  - @fleet-sdk/serializer@0.5.0
  - @fleet-sdk/crypto@0.5.0
  - @fleet-sdk/core@0.5.0

## 0.4.1

### Patch Changes

- Updated dependencies [d6ef248]
- Updated dependencies [28e3467]
  - @fleet-sdk/serializer@0.4.1
  - @fleet-sdk/common@0.4.1
  - @fleet-sdk/core@0.4.1
  - @fleet-sdk/crypto@0.4.1

## 0.4.0

### Minor Changes

- 66b70a2: Add `ProveDLog` transaction signing and verification
- 3fda2cc: Add hex encoding support to `ErgoHDKey#fromExtendedKey()`
- 9ff14d9: Add `ErgoHDKey#isNeutered()`, `ErgoHDKey#isExtended()`, and `ErgoHDKey#hasPrivateKey()` utility methods.
- 3fda2cc: Deprecate optioned arguments for `ErgoHDKey#fromExtendedKeys()` and create default constructor

### Patch Changes

- Updated dependencies [0089ed6]
- Updated dependencies [70aea89]
- Updated dependencies [253d37a]
- Updated dependencies [0089ed6]
  - @fleet-sdk/serializer@0.4.0
  - @fleet-sdk/crypto@0.4.0
  - @fleet-sdk/core@0.4.0

## 0.3.4

### Patch Changes

- 9f02ca0: Fix ESM and CJS modules export
- Updated dependencies [0fbe19f]
- Updated dependencies [9f02ca0]
  - @fleet-sdk/core@0.3.4

## 0.3.2

### Patch Changes

- 1d6e259: Create HD keys from options object
- Updated dependencies [1d6e259]
  - @fleet-sdk/core@0.3.2

## 0.2.3

### Patch Changes

- 1e0edd4: Fix missing `types` export in `package.json`
- Updated dependencies [ce1b6f3]
- Updated dependencies [1e0edd4]
  - @fleet-sdk/core@0.2.3

## 0.2.2

### Patch Changes

- @fleet-sdk/core@0.2.2

## 0.2.1

### Patch Changes

- edf2830: Fix module exporting.
- Updated dependencies [edf2830]
  - @fleet-sdk/core@0.2.1

## 0.2.0

### Patch Changes

- Updated dependencies [fffd1ed]
  - @fleet-sdk/core@0.2.0

## 0.1.3

### Patch Changes

- Updated dependencies [92d8477]
- Updated dependencies [280308a]
- Updated dependencies [e9f4d74]
- Updated dependencies [b51587f]
- Updated dependencies [40a23b2]
- Updated dependencies [be6364f]
- Updated dependencies [d59dc22]
- Updated dependencies [f91cccd]
- Updated dependencies [452f97d]
  - @fleet-sdk/common@0.1.3
  - @fleet-sdk/core@0.1.3

## 0.1.2

### Patch Changes

- 72a8b4f: Fix NPM provenance
- Updated dependencies [72a8b4f]
  - @fleet-sdk/common@0.1.2
  - @fleet-sdk/core@0.1.2

## 0.1.1

### Patch Changes

- ca22fab: Fix changesets
- Updated dependencies [ca22fab]
  - @fleet-sdk/common@0.1.1
  - @fleet-sdk/core@0.1.1

## 0.1.0

### Patch Changes

- 4759a8f: Add NPM provenance
- Updated dependencies [4759a8f]
- Updated dependencies [0b3c7bc]
- Updated dependencies [b67472a]
  - @fleet-sdk/common@0.1.0
  - @fleet-sdk/core@0.1.0

## 0.1.0-alpha.32

### Patch Changes

- 4759a8f: Add NPM provenance
- Updated dependencies [4759a8f]
  - @fleet-sdk/common@0.1.0-alpha.32
  - @fleet-sdk/core@0.1.0-alpha.32

## 0.1.0-alpha.31

### Patch Changes

- Updated dependencies [0b3c7bc]
- Updated dependencies [b67472a]
  - @fleet-sdk/core@0.1.0-alpha.31
  - @fleet-sdk/common@0.1.0-alpha.31
