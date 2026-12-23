---
description: "`MockChain`, parties, execution, and mocking helpers."
---

# @fleet-sdk/mock-chain

A simulated blockchain for testing transactions against real contract logic. Guide: [Testing Contracts](/guide/testing-contracts)

```bash
npm install --save-dev @fleet-sdk/mock-chain
```

## MockChain

### MockChain

Tracks a height, a timestamp, blockchain parameters, and a set of parties with their boxes.

```ts
class MockChain {
  constructor(height?: number);
  constructor(options?: MockChainOptions);
}
```

- **height**: starting height. Default `1`.
- **options.height**, **options.timestamp** (default: now), **options.parameters** (merged with [`BLOCKCHAIN_PARAMETERS`](#blockchain-parameters)).

| Property | Type | Description |
| --- | --- | --- |
| `height` | `number` | Current height, and the value of `HEIGHT` in contracts run by `execute()`. |
| `timestamp` | `number` | Current timestamp in milliseconds, also seen by contracts. |
| `parties` | `MockChainParty[]` | Registered parties. |
| `assetsMetadata` | `AssetMetadataMap` | Names and decimals used when logging balances. Key `"nanoerg"` is ERG. |

**Example**

```ts
import { MockChain } from "@fleet-sdk/mock-chain";

const chain = new MockChain({ height: 1_000 });
const alice = chain.newParty("Alice");
alice.addBalance({ nanoergs: 1_000_000_000n });
```

#### newParty()

Creates and registers a party.

```ts
newParty(name?: string): KeyedMockChainParty
newParty(options: NonKeyedMockChainPartyOptions): NonKeyedMockChainParty
```

- With a name or nothing: a keyed party with a random private key.
- With `{ ergoTree, name? }`: a non-keyed party representing a contract.

#### addParty()

Registers an existing party, or creates a non-keyed party from an ErgoTree.

```ts
addParty(party: KeyedMockChainParty): KeyedMockChainParty
addParty(party: NonKeyedMockChainParty, name?: string): NonKeyedMockChainParty
addParty(ergoTree: HexString, name?: string): NonKeyedMockChainParty
```

#### execute()

Signs and validates a transaction with the reference interpreter. On success, moves boxes between parties and mines one block.

```ts
execute(
  unsignedTransaction: ErgoUnsignedTransaction | EIP12UnsignedTransaction,
  options?: TransactionExecutionOptions,
  baseCost?: number
): boolean
```

- **options.signers**: keyed parties whose keys may sign. Default: all keyed parties.
- **options.throw**: if `false`, returns `false` on failure instead of throwing. Default `true`.
- **options.log**: print balance changes, or the failure reason.
- **baseCost**: initial cost added to script evaluation.
- **Returns** `true` on success.
- **Throws** `InsufficientBoxValue` if an output holds less than the minimum value for its size, or the interpreter's error on failure, unless `throw: false`.

The minimum is calculated from the chain's `minValuePerByte` parameter. Create the chain with `parameters: { minValuePerByte: 0 }` to disable the check.

New boxes get their final `transactionId`, `index`, and `boxId`. Outputs whose ErgoTree matches no party are not tracked. The transaction object you pass isn't modified.

#### newBlock()

Advances one block (height + 1, timestamp + 2 minutes).

```ts
newBlock(): void
```

#### newBlocks()

```ts
newBlocks(count: number): void
```

#### jumpTo()

Advances to a height.

```ts
jumpTo(newHeight: number): void
```

#### clearUTxOSet()

Removes every party's boxes.

```ts
clearUTxOSet(): void
```

#### reset()

Clears boxes and restores the starting height and timestamp.

```ts
reset(options?: { clearParties?: boolean }): void
```

- **options.clearParties**: also remove all parties.

## Parties

### MockChainParty

Base class for parties. Methods that add funds return the party, so calls can be chained.

| Member | Description |
| --- | --- |
| `name` | The given name, or the encoded address. |
| `address` | The party's `ErgoAddress`. |
| `ergoTree` | The party's ErgoTree. |
| `utxos` | The party's boxes, as a [`MockUTxOCollection`](#mockutxocollection). Pass it directly to `TransactionBuilder.from()`. |
| `balance` | `PartyBalance`, the sum of `utxos`. |
| `chain` | The `MockChain`. |
| `addUTxOs(utxos)` | Adds boxes or box candidates (candidates get a mocked ID). Registers the party with the chain if needed. |
| `withUTxOs(utxos)` | Same as `addUTxOs()`. |
| `addBalance(balance, additionalRegisters?)` | Adds one box with the given ERG (default `SAFE_MIN_BOX_VALUE`) and tokens. |
| `withBalance(balance, additionalRegisters?)` | Same as `addBalance()`. |
| `toString(width?)` | A formatted balance table. |

### KeyedMockChainParty

A party with a random private key, created by `newParty()`.

```ts
class KeyedMockChainParty extends MockChainParty {
  constructor(chain: MockChain, name?: string);
  readonly key: ErgoHDKey;
}
```

### NonKeyedMockChainParty

A party identified by an ErgoTree, such as a contract.

```ts
class NonKeyedMockChainParty extends MockChainParty {
  constructor(chain: MockChain, ergoTree: HexString, name?: string);
}
```

### MockUTxOCollection

The type of a party's `utxos`, a [`Collection`](/api/common#collection) of `Box<bigint>`. Exported as a type only. Besides `toArray()`, `add()`, and the other collection members, it has:

| Member | Description |
| --- | --- |
| `remove(boxIdOrIndex)` | Removes a box and returns the new length. Throws `NotFoundError` for an unknown box ID and `RangeError` for an out-of-range index. |
| `clear()` | Removes all boxes. |
| `exists(boxId)` | Whether the collection has the box. |
| `some(predicate)` | Whether any box matches. |

## Execution and Mocking

### execute()

Signs and validates a transaction without a `MockChain`. Used by `MockChain.execute()`.

```ts
function execute(
  unsignedTx: EIP12UnsignedTransaction,
  keys: ErgoHDKey[],
  parameters?: ExecutionParameters
): TransactionExecutionResult
```

- **parameters.context**: a custom context. Its headers must include `unparsedBytes`, and each `id` must be the hash of the header's contents. Create it with [`mockBlockchainStateContext()`](#mockblockchainstatecontext) to meet both rules.
- **Throws** if a key has no private key. Validation failures are returned as `{ success: false, reason }`.

### mockUTxO()

Creates a box with a valid ID. Unspecified fields get defaults: value `SAFE_MIN_BOX_VALUE`, no tokens or registers, a random transaction ID, index 0.

```ts
type MockBoxOptions = Partial<Omit<Box<bigint>, "boxId">> & { ergoTree: string };

function mockUTxO<R extends NonMandatoryRegisters>(
  mock: MockBoxOptions & { additionalRegisters: R }
): Box<bigint, R & NonMandatoryRegisters>
function mockUTxO(mock: MockBoxOptions): Box<bigint>
```

When `additionalRegisters` is given, the returned box keeps its register types.

**Example**

```ts
import { mockUTxO } from "@fleet-sdk/mock-chain";

const box = mockUTxO({
  ergoTree: "0008cd03fe069cc37c9496306720b313919db2a5de88f6bb83d82fd60522b263e9eb4d06",
  value: 5_000_000_000n
});
```

### mockHeaders()

Creates consecutive block headers from newest to oldest, starting at `options.fromHeight` (default `count`). Each `id` is computed from the header's contents, and each `parentId` is the ID of the header one block below.

```ts
function mockHeaders(count: number, options?: HeaderMockingOptions): Header[]
```

- **options.fromHeight**, **options.fromTimestamp**: height and timestamp of the newest header. Older headers go back one block and two minutes at a time.
- **options.parentId**: parent of the oldest header. Default random.

**Example**

```ts
import { mockHeaders } from "@fleet-sdk/mock-chain";

mockHeaders(3, { fromHeight: 100 }).map((header) => header.height); // [100, 99, 98]
```

### mockBlockchainStateContext()

Creates the blockchain context (headers and pre-header) the interpreter needs.

```ts
function mockBlockchainStateContext(options?: BlockchainContextMockingOptions): BlockchainStateContext
```

### BLOCKCHAIN_PARAMETERS

Mainnet blockchain parameters at height 1,283,632, used by default:

```ts
const BLOCKCHAIN_PARAMETERS = {
  storageFeeFactor: 1250000,
  minValuePerByte: 360,
  maxBlockSize: 1271009,
  tokenAccessCost: 100,
  inputCost: 2407,
  dataInputCost: 100,
  outputCost: 197,
  maxBlockCost: 8001091,
  blockVersion: 3
};
```

## Types

| Type | Definition |
| --- | --- |
| `MockChainOptions` | `{ height?: number; timestamp?: number; parameters?: Partial<BlockchainParameters> }` |
| `BlockState` | `{ height: number; timestamp: number; parameters: BlockchainParameters }` |
| `ResetOptions` | `{ clearParties?: boolean }` |
| `NonKeyedMockChainPartyOptions` | `{ name?: string; ergoTree: string }` |
| `TransactionExecutionOptions` | `{ signers?: KeyedMockChainParty[]; throw?: boolean; log?: boolean }` |
| `AssetMetadata` | `{ name?: string; decimals?: number }` |
| `AssetMetadataMap` | `Map<"nanoerg" \| string, AssetMetadata>` |
| `AddBalance` | `{ nanoergs?: Amount; tokens?: TokenAmount<Amount>[] }` |
| `PartyBalance` | `{ nanoergs: bigint; tokens: TokenAmount<bigint>[] }` |
| `MockUTxOInput` | `OneOrMore<BoxCandidate<Amount>> \| OneOrMore<Box<Amount>>` |
| `ExecutionParameters` | `{ context?: BlockchainStateContext; parameters?: BlockchainParameters; network?: Network; baseCost?: number }` |
| `TransactionExecutionSuccess` | `{ success: true }` |
| `TransactionExecutionFailure` | `{ success: false; reason: Error }` |
| `TransactionExecutionResult` | `TransactionExecutionSuccess \| TransactionExecutionFailure` |
| `HeaderMockingOptions` | `{ parentId?: string; version?: number; fromHeight?: number; fromTimestamp?: number }` |
| `BlockchainContextMockingOptions` | `{ headers?: { quantity: number } & HeaderMockingOptions }` |
| `Header` | A mocked block header: `id`, `parentId`, `version`, `height`, roots, `timestamp`, `nBits`, `extensionHash`, `powSolutions`, `votes` |
| `PoWSolutions` | `{ pk: string; w: string; n: string; d: string }` |
