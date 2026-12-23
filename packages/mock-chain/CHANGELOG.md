# @fleet-sdk/mock-chain

## 0.13.0-beta.3

### Minor Changes

- 492e6ab: **Behavior change:** `MockChain` and `execute()` now reject transactions with outputs below the minimum box value, according to the `minValuePerByte` blockchain parameter

### Patch Changes

- 492e6ab: Preserve register types in `mockUTxO()`
- 492e6ab: Fix `MockChain.execute()` failing for an `ErgoUnsignedTransaction` created by another loaded copy of `@fleet-sdk/core`
- Updated dependencies [492e6ab]
- Updated dependencies [492e6ab]
- Updated dependencies [492e6ab]
- Updated dependencies [492e6ab]
- Updated dependencies [492e6ab]
- Updated dependencies [1bec992]
- Updated dependencies [492e6ab]
- Updated dependencies [492e6ab]
- Updated dependencies [492e6ab]
  - @fleet-sdk/core@0.13.0-beta.3
  - @fleet-sdk/serializer@0.13.0-beta.3
  - @fleet-sdk/wallet@0.13.0-beta.3
  - @fleet-sdk/common@0.13.0-beta.3

## 0.13.0-beta.1

### Minor Changes

- f93ecb1: Export `MockUTxOCollection` type

### Patch Changes

- f93ecb1: Preserve the party type when chaining `addBalance()`, `withBalance()`, `addUTxOs()` and `withUTxOs()`
- Updated dependencies [f93ecb1]
- Updated dependencies [f93ecb1]
- Updated dependencies [f93ecb1]
- Updated dependencies [f93ecb1]
- Updated dependencies [f93ecb1]
- Updated dependencies [f93ecb1]
  - @fleet-sdk/core@0.13.0-beta.1
  - @fleet-sdk/serializer@0.13.0-beta.1
  - @fleet-sdk/common@0.13.0-beta.1

## 0.13.0-beta.0

### Minor Changes

- 85386ae: **Behavior change:** require Node.js 22 or later
- d9da181: **Behavior change:** calculate the ids of mocked headers from their contents, as required by `sigmastate-js@0.6`. Custom contexts passed to `execute()` must follow the same rule and include `unparsedBytes` in each header, or be created with `mockBlockchainStateContext()`
- ccc2203: **Behavior change:** `mockHeaders()` now returns headers from newest to oldest, with each `parentId` pointing to the header one block below, instead of chaining them in reverse
- ccc2203: **Behavior change:** contracts executed by `MockChain` now see `HEIGHT` equal to `chain.height`, instead of `chain.height + 1`, and the current chain timestamp, instead of one 20 minutes behind
- d9da181: Bump `sigmastate-js` to `0.6.3`

### Patch Changes

- ccc2203: Fix the return type of `MockChain.addParty()` to `NonKeyedMockChainParty` when called with an ErgoTree
- ccc2203: Set the actual `transactionId`, `index` and `boxId` on boxes created by `MockChain.execute()`
- ccc2203: Merge partial blockchain `parameters` passed to `MockChain` with the defaults, instead of dropping the omitted ones
- 9a570f2: Bump `diff` to `v8`
- c713c99: Fix `MockChain.execute()` removing outputs from the caller's transaction object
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
- Updated dependencies [5eb5554]
- Updated dependencies [5eb5554]
- Updated dependencies [5eb5554]
- Updated dependencies [9f5f342]
- Updated dependencies [144ce49]
- Updated dependencies [c165482]
- Updated dependencies [a4e5179]
- Updated dependencies [fb4acae]
- Updated dependencies [fb4acae]
- Updated dependencies [ae07531]
- Updated dependencies [6f02602]
- Updated dependencies [c4fdc69]
- Updated dependencies [67b70cc]
- Updated dependencies [c85087f]
- Updated dependencies [4c2ff15]
- Updated dependencies [0410725]
- Updated dependencies [962f445]
- Updated dependencies [3e82da2]
- Updated dependencies [129c247]
- Updated dependencies [129c247]
- Updated dependencies [e466ffd]
- Updated dependencies [fb4acae]
- Updated dependencies [fb4acae]
- Updated dependencies [fb4acae]
- Updated dependencies [5eb5554]
- Updated dependencies [482fe12]
- Updated dependencies [8987a14]
- Updated dependencies [e466ffd]
  - @fleet-sdk/serializer@0.13.0-beta.0
  - @fleet-sdk/core@0.13.0-beta.0
  - @fleet-sdk/common@0.13.0-beta.0
  - @fleet-sdk/crypto@0.13.0-beta.0
  - @fleet-sdk/wallet@0.13.0-beta.0

## 0.12.0

### Patch Changes

- Updated dependencies [4f3bdff]
- Updated dependencies [4f3bdff]
  - @fleet-sdk/core@0.12.0
  - @fleet-sdk/wallet@0.12.0

## 0.11.0

### Patch Changes

- Updated dependencies [fbb4ff0]
- Updated dependencies [c175957]
  - @fleet-sdk/crypto@0.11.0
  - @fleet-sdk/wallet@0.11.0
  - @fleet-sdk/serializer@0.11.0
  - @fleet-sdk/core@0.11.0

## 0.10.0

### Minor Changes

- 4d72f9c: Execute transactions in `EIP-12` object format

### Patch Changes

- d21f405: Add parties cleanup and re-inclusion
- Updated dependencies [b17af12]
- Updated dependencies [5125398]
- Updated dependencies [fd4ffd7]
- Updated dependencies [799fff2]
  - @fleet-sdk/common@0.10.0
  - @fleet-sdk/core@0.10.0
  - @fleet-sdk/crypto@0.10.0
  - @fleet-sdk/serializer@0.10.0
  - @fleet-sdk/wallet@0.10.0

## 0.9.2

### Patch Changes

- 23f528e: Assume `height = 1` as new default in the `MockChain` constructor

## 0.9.1

### Patch Changes

- Updated dependencies [59018ee]
  - @fleet-sdk/common@0.9.1
  - @fleet-sdk/serializer@0.9.1
  - @fleet-sdk/core@0.9.1
  - @fleet-sdk/crypto@0.9.1
  - @fleet-sdk/wallet@0.9.1

## 0.9.0

### Patch Changes

- Updated dependencies [c558227]
- Updated dependencies [eeb2f66]
- Updated dependencies [eeb2f66]
- Updated dependencies [ed7e44c]
- Updated dependencies [a33850a]
  - @fleet-sdk/serializer@0.9.0
  - @fleet-sdk/core@0.9.0
  - @fleet-sdk/wallet@0.9.0

## 0.8.5

### Patch Changes

- Updated dependencies [be6867a]
- Updated dependencies [3b2a774]
- Updated dependencies [07bafd5]
- Updated dependencies [2e627a5]
  - @fleet-sdk/serializer@0.8.5
  - @fleet-sdk/common@0.8.5
  - @fleet-sdk/core@0.8.5
  - @fleet-sdk/wallet@0.8.5
  - @fleet-sdk/crypto@0.8.5

## 0.8.4

### Patch Changes

- 0ce3a99: Improve `sigmastate-interpreter` error handling.

## 0.8.3

### Patch Changes

- Updated dependencies [9c04d3c]
  - @fleet-sdk/serializer@0.8.3
  - @fleet-sdk/common@0.8.3
  - @fleet-sdk/wallet@0.8.3
  - @fleet-sdk/core@0.8.3
  - @fleet-sdk/crypto@0.8.3

## 0.8.2

### Patch Changes

- Updated dependencies [66d6fc9]
- Updated dependencies [9a244b5]
- Updated dependencies [1c8541a]
- Updated dependencies [1b07c4a]
  - @fleet-sdk/serializer@0.8.2
  - @fleet-sdk/crypto@0.8.2
  - @fleet-sdk/wallet@0.8.2
  - @fleet-sdk/core@0.8.2

## 0.8.1

### Patch Changes

- Updated dependencies [c0a3d35]
- Updated dependencies [c0a3d35]
  - @fleet-sdk/core@0.8.1
  - @fleet-sdk/wallet@0.8.1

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
  - @fleet-sdk/wallet@0.8.0

## 0.7.0

### Patch Changes

- Updated dependencies [a08a573]
- Updated dependencies [9fceb6f]
- Updated dependencies [62025c4]
  - @fleet-sdk/core@0.7.0
  - @fleet-sdk/serializer@0.7.0
  - @fleet-sdk/wallet@0.7.0

## 0.6.4

### Patch Changes

- Updated dependencies [504974e]
  - @fleet-sdk/common@0.6.4
  - @fleet-sdk/core@0.6.4
  - @fleet-sdk/crypto@0.6.4
  - @fleet-sdk/serializer@0.6.4
  - @fleet-sdk/wallet@0.6.4

## 0.6.1

### Patch Changes

- Updated dependencies [ece573c]
  - @fleet-sdk/core@0.6.1
  - @fleet-sdk/wallet@0.6.1

## 0.5.1

### Patch Changes

- 82a5fdf: Fix `UTxO` invalidation after transaction execution

## 0.5.0

### Patch Changes

- Updated dependencies [9dd0b55]
- Updated dependencies [6ecfd2e]
- Updated dependencies [9fdcc12]
- Updated dependencies [9fdcc12]
- Updated dependencies [8f14d37]
- Updated dependencies [07a31d0]
  - @fleet-sdk/serializer@0.5.0
  - @fleet-sdk/crypto@0.5.0
  - @fleet-sdk/wallet@0.5.0
  - @fleet-sdk/core@0.5.0

## 0.4.2

### Patch Changes

- 42f03aa: Fix `picocolors` imports
- 42f03aa: Bump SigmaJS to v0.4.6

## 0.4.1

### Patch Changes

- bd7dd59: Replace sigma-rust with SigmaJS as the execution backend
- Updated dependencies [d6ef248]
- Updated dependencies [28e3467]
  - @fleet-sdk/serializer@0.4.1
  - @fleet-sdk/common@0.4.1
  - @fleet-sdk/core@0.4.1
  - @fleet-sdk/wallet@0.4.1
  - @fleet-sdk/crypto@0.4.1

## 0.4.0

### Patch Changes

- Updated dependencies [66b70a2]
- Updated dependencies [0089ed6]
- Updated dependencies [70aea89]
- Updated dependencies [3fda2cc]
- Updated dependencies [253d37a]
- Updated dependencies [9ff14d9]
- Updated dependencies [0089ed6]
- Updated dependencies [3fda2cc]
  - @fleet-sdk/wallet@0.4.0
  - @fleet-sdk/serializer@0.4.0
  - @fleet-sdk/crypto@0.4.0
  - @fleet-sdk/core@0.4.0

## 0.3.4

### Patch Changes

- 9f02ca0: Fix ESM and CJS modules export
- Updated dependencies [0fbe19f]
- Updated dependencies [9f02ca0]
  - @fleet-sdk/core@0.3.4
  - @fleet-sdk/serializer@0.3.4
  - @fleet-sdk/common@0.3.4
  - @fleet-sdk/crypto@0.3.4
  - @fleet-sdk/wallet@0.3.4

## 0.3.2

### Patch Changes

- 1d6e259: Set all fields, except `ergoTree`, optional on `mockUTxO` function
- Updated dependencies [1d6e259]
- Updated dependencies [1d6e259]
- Updated dependencies [1d6e259]
- Updated dependencies [1d6e259]
  - @fleet-sdk/wallet@0.3.2
  - @fleet-sdk/common@0.3.2
  - @fleet-sdk/core@0.3.2
  - @fleet-sdk/crypto@0.3.2
  - @fleet-sdk/serializer@0.3.2

## 0.2.3

### Patch Changes

- 1e0edd4: Fix missing `types` export in `package.json`
- Updated dependencies [37cdfdd]
- Updated dependencies [ce1b6f3]
- Updated dependencies [1e0edd4]
- Updated dependencies [65d5b33]
- Updated dependencies [514dcd2]
  - @fleet-sdk/serializer@0.2.3
  - @fleet-sdk/core@0.2.3
  - @fleet-sdk/common@0.2.3
  - @fleet-sdk/crypto@0.2.3
  - @fleet-sdk/wallet@0.2.3

## 0.2.2

### Patch Changes

- Updated dependencies [9cbd414]
  - @fleet-sdk/common@0.2.2
  - @fleet-sdk/core@0.2.2
  - @fleet-sdk/crypto@0.2.2
  - @fleet-sdk/serializer@0.2.2
  - @fleet-sdk/wallet@0.2.2

## 0.2.1

### Patch Changes

- edf2830: Fix module exporting.
- Updated dependencies [edf2830]
  - @fleet-sdk/serializer@0.2.1
  - @fleet-sdk/common@0.2.1
  - @fleet-sdk/crypto@0.2.1
  - @fleet-sdk/wallet@0.2.1
  - @fleet-sdk/core@0.2.1

## 0.2.0

### Minor Changes

- 2d302dc: Add `MockChain.addParty()` method for non-keyed parties inclusion.
- 98ad92c: Add `MockChain.reset()` method.

### Patch Changes

- Updated dependencies [5a79c57]
- Updated dependencies [fffd1ed]
- Updated dependencies [76d4c3d]
- Updated dependencies [cd877ce]
- Updated dependencies [8a13a29]
- Updated dependencies [a491ab9]
- Updated dependencies [3236dd8]
- Updated dependencies [cd877ce]
- Updated dependencies [e532fb8]
- Updated dependencies [9bd393b]
- Updated dependencies [2ab9661]
- Updated dependencies [2ab9661]
  - @fleet-sdk/common@0.2.0
  - @fleet-sdk/core@0.2.0
  - @fleet-sdk/serializer@0.2.0
  - @fleet-sdk/crypto@0.2.0
  - @fleet-sdk/wallet@0.2.0

## 0.1.0

### Minor Changes

- c07d23b: Add `MockChain.clearUTxOSet()` method.
- d80caa7: Introduce `@fleet-sdk/mock-chain` package.
- f36d32e: Add `mockUTxO` function.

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
  - @fleet-sdk/wallet@0.1.3
