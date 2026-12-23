# @fleet-sdk/core

## 0.13.0-beta.3

### Minor Changes

- 492e6ab: **Behavior change:** `TransactionBuilder.build()` now throws `InsufficientBoxValue` if any output, including the fee, holds less than the minimum box value. Use `settings.allowDustOutputs()` to opt out
- 492e6ab: `OutputBuilder.estimateSize()` and `estimateMinBoxValue()` no longer require a creation height. If it is not set, the largest possible height is assumed
- 492e6ab: `ErgoUnsignedInput.setContextExtension()` now accepts callbacks, which are resolved during `TransactionBuilder.build()`. Use `(ctx) => SInt(ctx.outputIndex(output))` to reference the final index of an output

### Patch Changes

- 492e6ab: Fix `OutputBuilder.build()` silently dropping tokens with negative amounts; it now throws `InsufficientTokenAmount`
- Updated dependencies [492e6ab]
- Updated dependencies [1bec992]
- Updated dependencies [492e6ab]
- Updated dependencies [492e6ab]
  - @fleet-sdk/serializer@0.13.0-beta.3
  - @fleet-sdk/common@0.13.0-beta.3

## 0.13.0-beta.2

### Patch Changes

- 2f7a3f7: Fix `ErgoBox.validate()` and `ErgoBox#isValid()` throwing on boxes that can't be serialized, such as one with a malformed `ergoTree`. They now return `false`
- Updated dependencies [2f7a3f7]
  - @fleet-sdk/serializer@0.13.0-beta.2

## 0.13.0-beta.1

### Minor Changes

- f93ecb1: Make all error classes, and errors thrown by `ErgoAddress`, extend `FleetError`, so `name` is the class name instead of `"Error"`
- f93ecb1: Export `NonStandardizedMinting` and the `TransactionBuilderSettings`, `FleetPluginContext`, `ErgoBoxCandidate`, `ErgoUnsignedTransactionChain`, `SelectionTarget`, `ISelectionStrategy` and `SelectorFunction` types

### Patch Changes

- f93ecb1: Fix swapped error messages of `UndefinedCreationHeight` and `UndefinedMintingContext`
- Updated dependencies [f93ecb1]
- Updated dependencies [f93ecb1]
- Updated dependencies [f93ecb1]
  - @fleet-sdk/serializer@0.13.0-beta.1
  - @fleet-sdk/common@0.13.0-beta.1

## 0.13.0-beta.0

### Minor Changes

- acb4e76: Support custom `valuePerByte` setting in `TransactionBuilder` for change boxes
- e466ffd: **Behavior change:** enforce the minimum box value for ERG-only and isolated ERG change boxes. Builds that previously produced dust change now select additional inputs, or throw `InsufficientInputs` when none are available
- 85386ae: **Behavior change:** require Node.js 22 or later
- e466ffd: Add `OutputBuilder.clone()`. `TransactionBuilder.build()` no longer mutates the provided outputs

### Patch Changes

- 129c247: Fix accumulative selection picking the same box more than once when it contains duplicate token IDs
- e466ffd: Throw `MalformedTransaction` when building a transaction without inputs or outputs
- fb4acae: Validate payload length and network in `ErgoMessage.decode()`, and reject hashes that are not 32 bytes long in the `ErgoMessage` constructor
- fb4acae: Fix `InputsCollection` ignoring the `index` option when adding inputs
- 5eb5554: Throw a `RangeError` on invalid sizes in `TransactionBuilderSettings.setMaxTokensPerChangeBox()`
- e466ffd: Reject EIP-4 minting from outside of the minting box when `tokenId` is omitted
- e466ffd: Fix underestimated minimum box value of token change boxes and of minting outputs with default EIP-4 registers
- 470b8e9: Fix `ErgoAddress.toP2SH()` hashing the full ErgoTree instead of the proposition bytes, which produced addresses whose boxes cannot be spent. Constant-segregated trees now throw, as their P2SH hash cannot be derived from the raw tree bytes
- e466ffd: Keep the minting input selected as the first input when inputs are re-selected to cover change
- 129c247: Reject non-positive token amounts when minting with `OutputBuilder` and in `TransactionBuilder.burnTokens()`
- fb4acae: Reject encoded message hashes (`ADH`), unknown address types, invalid networks, and P2SH hashes that are not 24 bytes long in address validation. `validateAddress()` now returns `false` instead of throwing on malformed strings
- 0410725: Fix `TokensCollection` minting metadata pointing to the wrong token after other tokens are inserted or removed
- e466ffd: Throw `InsufficientInputs` when the selected inputs can't cover the ERG or token targets, instead of returning an unbalanced transaction or crashing with unrelated errors
- 8987a14: Improve build outputs
- e466ffd: Allow a creation height of `0` when estimating output size
- Updated dependencies [129c247]
- Updated dependencies [129c247]
- Updated dependencies [c165482]
- Updated dependencies [fb4acae]
- Updated dependencies [c165482]
- Updated dependencies [af58b9b]
- Updated dependencies [85386ae]
- Updated dependencies [129c247]
- Updated dependencies [129c247]
- Updated dependencies [db334b0]
- Updated dependencies [9f5f342]
- Updated dependencies [c165482]
- Updated dependencies [fb4acae]
- Updated dependencies [ae07531]
- Updated dependencies [6f02602]
- Updated dependencies [c4fdc69]
- Updated dependencies [67b70cc]
- Updated dependencies [c85087f]
- Updated dependencies [962f445]
- Updated dependencies [3e82da2]
- Updated dependencies [129c247]
- Updated dependencies [129c247]
- Updated dependencies [fb4acae]
- Updated dependencies [fb4acae]
- Updated dependencies [fb4acae]
- Updated dependencies [482fe12]
- Updated dependencies [8987a14]
  - @fleet-sdk/serializer@0.13.0-beta.0
  - @fleet-sdk/common@0.13.0-beta.0
  - @fleet-sdk/crypto@0.13.0-beta.0

## 0.12.0

### Minor Changes

- 4f3bdff: Add ErgoTree named constants replacing support
- 4f3bdff: Add ErgoTree construction from ergoc compiler JSON output

## 0.11.0

### Patch Changes

- Updated dependencies [fbb4ff0]
- Updated dependencies [c175957]
  - @fleet-sdk/crypto@0.11.0
  - @fleet-sdk/serializer@0.11.0

## 0.10.0

### Minor Changes

- 799fff2: Filter out tokens with zero amounts on output build

### Patch Changes

- 5125398: Support instantiating `ErgoBox` from another `ErgoBox`
- fd4ffd7: Support context extension variables merging
- Updated dependencies [b17af12]
  - @fleet-sdk/common@0.10.0
  - @fleet-sdk/crypto@0.10.0
  - @fleet-sdk/serializer@0.10.0

## 0.9.1

### Patch Changes

- Updated dependencies [59018ee]
  - @fleet-sdk/common@0.9.1
  - @fleet-sdk/serializer@0.9.1
  - @fleet-sdk/crypto@0.9.1

## 0.9.0

### Minor Changes

- eeb2f66: Add `ErgoTree` template extraction
- eeb2f66: Add `ErgoTree` constant replacement

### Patch Changes

- a33850a: Add `OutputBuilder` creation from `Box` object
- Updated dependencies [c558227]
- Updated dependencies [ed7e44c]
  - @fleet-sdk/serializer@0.9.0

## 0.8.5

### Patch Changes

- Updated dependencies [be6867a]
- Updated dependencies [3b2a774]
- Updated dependencies [07bafd5]
- Updated dependencies [2e627a5]
  - @fleet-sdk/serializer@0.8.5
  - @fleet-sdk/common@0.8.5
  - @fleet-sdk/crypto@0.8.5

## 0.8.3

### Patch Changes

- Updated dependencies [9c04d3c]
  - @fleet-sdk/serializer@0.8.3
  - @fleet-sdk/common@0.8.3
  - @fleet-sdk/crypto@0.8.3

## 0.8.2

### Patch Changes

- Updated dependencies [66d6fc9]
- Updated dependencies [9a244b5]
- Updated dependencies [1c8541a]
- Updated dependencies [1b07c4a]
  - @fleet-sdk/serializer@0.8.2
  - @fleet-sdk/crypto@0.8.2

## 0.8.1

### Patch Changes

- c0a3d35: Override ErgoTree encoding network from constructor params
- c0a3d35: Add `ErgoTree.encode()` method

## 0.8.0

### Minor Changes

- 9f8b5ee: Add transaction chain building

### Patch Changes

- Updated dependencies [a47a5fd]
- Updated dependencies [36adc61]
- Updated dependencies [b2ce7aa]
  - @fleet-sdk/serializer@0.8.0
  - @fleet-sdk/common@0.8.0
  - @fleet-sdk/crypto@0.8.0

## 0.7.0

### Minor Changes

- a08a573: Add `ensureInclusion` flag to the `TransactionBuilder#from` method to ensure both inclusion and order of inputs

### Patch Changes

- Updated dependencies [9fceb6f]
- Updated dependencies [62025c4]
  - @fleet-sdk/serializer@0.7.0

## 0.6.4

### Patch Changes

- Updated dependencies [504974e]
  - @fleet-sdk/common@0.6.4
  - @fleet-sdk/crypto@0.6.4
  - @fleet-sdk/serializer@0.6.4

## 0.6.1

### Patch Changes

- ece573c: Set default token limit for a single box to `100`

## 0.5.0

### Minor Changes

- 8f14d37: Add `ErgoMessage` class for arbitrary data signing

### Patch Changes

- Updated dependencies [9dd0b55]
- Updated dependencies [6ecfd2e]
  - @fleet-sdk/serializer@0.5.0
  - @fleet-sdk/crypto@0.5.0

## 0.4.1

### Patch Changes

- Updated dependencies [d6ef248]
- Updated dependencies [28e3467]
  - @fleet-sdk/serializer@0.4.1
  - @fleet-sdk/common@0.4.1
  - @fleet-sdk/crypto@0.4.1

## 0.4.0

### Patch Changes

- Updated dependencies [0089ed6]
- Updated dependencies [70aea89]
- Updated dependencies [253d37a]
- Updated dependencies [0089ed6]
  - @fleet-sdk/serializer@0.4.0
  - @fleet-sdk/crypto@0.4.0

## 0.3.4

### Patch Changes

- 0fbe19f: Keep assets call order when minting a token
- 9f02ca0: Fix ESM and CJS modules export
- Updated dependencies [9f02ca0]
  - @fleet-sdk/serializer@0.3.4
  - @fleet-sdk/common@0.3.4
  - @fleet-sdk/crypto@0.3.4

## 0.3.2

### Patch Changes

- 1d6e259: Accept `SConstant` type in `OutputBuilder#setAdditionalRegisters()` and `ErgoUnsignedInput#setContextExtension()` methods
- Updated dependencies [1d6e259]
- Updated dependencies [1d6e259]
  - @fleet-sdk/common@0.3.2
  - @fleet-sdk/crypto@0.3.2
  - @fleet-sdk/serializer@0.3.2

## 0.2.3

### Patch Changes

- ce1b6f3: Add `addNfts` convenience method to `OutputBuilder`
- 1e0edd4: Fix missing `types` export in `package.json`
- Updated dependencies [37cdfdd]
- Updated dependencies [1e0edd4]
- Updated dependencies [65d5b33]
- Updated dependencies [514dcd2]
  - @fleet-sdk/serializer@0.2.3
  - @fleet-sdk/common@0.2.3
  - @fleet-sdk/crypto@0.2.3

## 0.2.2

### Patch Changes

- Updated dependencies [9cbd414]
  - @fleet-sdk/common@0.2.2
  - @fleet-sdk/crypto@0.2.2
  - @fleet-sdk/serializer@0.2.2

## 0.2.1

### Patch Changes

- edf2830: Fix module exporting.
- Updated dependencies [edf2830]
  - @fleet-sdk/serializer@0.2.1
  - @fleet-sdk/common@0.2.1
  - @fleet-sdk/crypto@0.2.1

## 0.2.0

### Patch Changes

- fffd1ed: Fix wrong minimal amount estimation while minting a token.
- Updated dependencies [5a79c57]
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
  - @fleet-sdk/serializer@0.2.0
  - @fleet-sdk/crypto@0.2.0

## 0.1.3

### Patch Changes

- 92d8477: Move `Collection` model from core to common package.
- b51587f: **Transaction Builder**: add `setFee` method to the plugin context.
- f91cccd: Add `ErgoTree` model.
- Updated dependencies [92d8477]
- Updated dependencies [280308a]
- Updated dependencies [e9f4d74]
- Updated dependencies [40a23b2]
- Updated dependencies [be6364f]
- Updated dependencies [d59dc22]
- Updated dependencies [452f97d]
  - @fleet-sdk/common@0.1.3

## 0.1.2

### Patch Changes

- 72a8b4f: Fix NPM provenance
- Updated dependencies [72a8b4f]
  - @fleet-sdk/common@0.1.2

## 0.1.1

### Patch Changes

- ca22fab: Fix changesets
- Updated dependencies [ca22fab]
  - @fleet-sdk/common@0.1.1

## 0.1.0

### Patch Changes

- 4759a8f: Add NPM provenance
- 0b3c7bc: Improve `OutputBuilder.setAdditionalRegisters()` type safety
- Updated dependencies [4759a8f]
- Updated dependencies [b67472a]
  - @fleet-sdk/common@0.1.0

## 0.1.0-alpha.32

### Patch Changes

- 4759a8f: Add NPM provenance
- Updated dependencies [4759a8f]
  - @fleet-sdk/common@0.1.0-alpha.32

## 0.1.0-alpha.31

### Patch Changes

- 0b3c7bc: Improve `OutputBuilder.setAdditionalRegisters()` type safety
- Updated dependencies [b67472a]
  - @fleet-sdk/common@0.1.0-alpha.31
