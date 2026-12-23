---
description: "`TransactionBuilder`, its settings, and plugin types."
---

# TransactionBuilder

`@fleet-sdk/core` · Guide: [Building Transactions](/transaction-building)

## Classes

### TransactionBuilder

Describes a transaction and builds it into an [`ErgoUnsignedTransaction`](/api/core/models#ergounsignedtransaction), selecting inputs and creating change.

```ts
class TransactionBuilder {
  constructor(creationHeight: number);
}
```

- **creationHeight**: the height assigned to outputs that don't set their own. Usually the current blockchain height.

**Example**

```ts
import { OutputBuilder, TransactionBuilder } from "@fleet-sdk/core";

const transaction = new TransactionBuilder(height)
  .from(inputs)
  .to(new OutputBuilder(1_000_000_000n, "9gNvAv97W71Wm33GoXgSQBFJxinFubKvE6wh2dEhFTSgYEe783j"))
  .sendChangeTo(changeAddress)
  .payMinFee()
  .build();
```

#### Properties

| Property | Type | Description |
| --- | --- | --- |
| `inputs` | `InputsCollection` | Candidate inputs added with `from()`. Not all of them are necessarily spent. |
| `dataInputs` | `InputsCollection` | Data inputs added with `withDataFrom()`. |
| `outputs` | `OutputsCollection` | Outputs added with `to()`, excluding fee and change. |
| `changeAddress` | `ErgoAddress \| undefined` | The address set with `sendChangeTo()`. |
| `fee` | `bigint \| undefined` | The fee set with `payFee()` or `payMinFee()`. |
| `burning` | `TokensCollection \| undefined` | Tokens declared with `burnTokens()`. |
| `settings` | [`TransactionBuilderSettings`](#transactionbuildersettings) | Builder settings. |
| `creationHeight` | `number` | The current creation height. |
| `and` | `TransactionBuilder` | Returns the builder itself, for readability: `.from(a).and.from(b)`. |

#### atHeight()

Changes the creation height.

```ts
atHeight(height: number): TransactionBuilder
```

#### from()

Adds candidate input boxes. At build time only enough of them to cover the transaction are selected, unless inclusion is enforced.

```ts
from(
  inputs: OneOrMore<Box<Amount>> | CollectionLike<Box<Amount>>,
  options?: { ensureInclusion?: boolean }
): TransactionBuilder
```

- **inputs**: one box, an array of boxes, or any object with a `toArray()` method returning boxes (such as a mock chain party's `utxos`). `ErgoUnsignedInput` instances keep their context extension.
- **options.ensureInclusion**: if `true`, every box in `inputs` is spent, ahead of selected inputs and in the given order. Default `false`.
- **Throws** `DuplicateInputError` if a box with the same ID was already added.

Related: [Controlling Input Selection](/guide/input-selection).

#### to()

Adds one or more outputs.

```ts
to(outputs: OneOrMore<OutputBuilder>, options?: CollectionAddOptions): TransactionBuilder
```

- **outputs**: an `OutputBuilder` or an array of them.
- **options.index**: position to insert at. Defaults to the end. Throws `RangeError` if out of bounds.

#### withDataFrom()

Adds data inputs: boxes the transaction's scripts can read without spending them.

```ts
withDataFrom(dataInputs: OneOrMore<Box<Amount>>, options?: CollectionAddOptions): TransactionBuilder
```

- **options.index**: position to insert at.

Related: [Reading Data Without Spending It](/guide/contract-interaction#reading-data-without-spending-it).

#### sendChangeTo()

Sets the address that receives unspent ERG and tokens from the selected inputs.

```ts
sendChangeTo(address: ErgoAddress | Base58String | HexString): TransactionBuilder
```

- **address**: an `ErgoAddress`, a base58 address, or an ErgoTree hex string.
- **Throws** `InvalidAddress` for a base58 address with a bad checksum.

Without a change address, inputs must match outputs exactly or `build()` throws.

#### payFee()

Sets the miner fee. A fee output is added after the outputs at build time.

```ts
payFee(amount: Amount): TransactionBuilder
```

#### payMinFee()

Sets the miner fee to [`RECOMMENDED_MIN_FEE_VALUE`](/api/common#recommended-min-fee-value) (1,100,000 nanoERG).

```ts
payMinFee(): TransactionBuilder
```

#### burnTokens()

Declares tokens to burn. The amounts are added to the selection target and excluded from the change. Calling it again adds to the list.

```ts
burnTokens(tokens: OneOrMore<TokenAmount<Amount>>): TransactionBuilder
```

- **Throws** `RangeError` if an amount is zero or negative.

Related: [Burning Tokens](/token-burning).

#### configure()

Gives a callback access to the builder's settings.

```ts
configure(callback: ConfigureCallback): TransactionBuilder
```

**Example**

```ts
new TransactionBuilder(height).configure((settings) => settings.allowTokenBurning().isolateErgOnChange());
```

#### configureSelector()

Registers a callback that receives the [`BoxSelector`](/api/core/box-selection#boxselector) before selection runs. Callbacks run in registration order.

```ts
configureSelector(selectorCallback: SelectorCallback): TransactionBuilder
```

The selector passed to the callback exposes `defineStrategy()`, `ensureInclusion()`, and `orderBy()`, but not `select()`.

#### extend()

Adds a plugin. Plugins run once each, in order, at the start of `build()`.

```ts
extend(plugin: FleetPlugin): TransactionBuilder
```

Related: [Writing Plugins](/guide/plugins).

#### eject()

Calls a function with direct access to the builder's internals.

```ts
eject(ejector: (context: {
  inputs: InputsCollection;
  dataInputs: InputsCollection;
  outputs: OutputsCollection;
  burning: TokensCollection | undefined;
  settings: TransactionBuilderSettings;
  selection: (callback: SelectorCallback) => void;
}) => void): TransactionBuilder
```

`selection` is equivalent to `configureSelector()`.

#### build()

Runs plugins, validates minting, selects inputs, creates change, resolves [context extension callbacks](/api/core/models#contextvarcallback), and returns the unsigned transaction.

```ts
build(): ErgoUnsignedTransaction
```

- **Returns** an [`ErgoUnsignedTransaction`](/api/core/models#ergounsignedtransaction). Outputs are ordered: your outputs, then the fee, then change. The `OutputBuilder`s you passed to `to()` aren't modified, so you can reuse them.
- **Throws**
  - `InsufficientInputs` if the candidate inputs can't cover the outputs, fee, burns, and the minimum value of each change box.
  - `MalformedTransaction` if there are no inputs or outputs, more than one token is minted, or ERG would be burned (typically a missing change address).
  - `NotAllowedTokenBurning` if tokens would be burned without `burnTokens()` or `allowTokenBurning()`.
  - `InvalidInput` if a selected input's `boxId` doesn't match its contents.
  - `NonStandardizedMinting` if a token minted in this transaction appears in more than one output.
  - `InvalidRegistersPacking`, `UndefinedCreationHeight`, or `InsufficientTokenAmount` from an output.
  - `InsufficientBoxValue` if an output, including the fee, holds less than the minimum value for its size.
  - `NotFoundError` if a context extension callback points at an output that isn't in the transaction, or `FleetError` if it doesn't return a value.
  - `DuplicateInputSelectionError` if a custom strategy selects a box twice.

### TransactionBuilderSettings

Settings returned by `TransactionBuilder#settings` and passed to `configure()`. Exported as a type only; you receive an instance from the builder. All setters return the settings object.

| Member | Default | Description |
| --- | --- | --- |
| `setMaxTokensPerChangeBox(max: number)` | `100` | Maximum distinct tokens per change box. Extra tokens go to additional change boxes. Throws `RangeError` unless `max` is an integer from 1 to 100. |
| `allowTokenBurning(allow = true)` | `false` | Allow any burn the transaction produces, including from plugins. |
| `allowTokenBurningFromPlugins(allow = true)` | `false` | Allow plugins to call `burnTokens()`. |
| `isolateErgOnChange(isolate = true)` | `false` | Put surplus ERG in its own change box instead of the first token change box. |
| `setValuePerByte(valuePerByte: Amount \| number)` | `360n` | nanoERG per byte used for the minimum value of every output, including change and fee. |
| `allowDustOutputs(allow = true)` | `false` | Allow outputs below the minimum box value. Nodes reject these transactions. |
| `maxTokensPerChangeBox` | | Current value (getter). |
| `canBurnTokens` | | Current value (getter). |
| `canBurnTokensFromPlugins` | | `true` if either burning setting allows plugins (getter). |
| `shouldIsolateErgOnChange` | | Current value (getter). |
| `canCreateDustOutputs` | | Current value (getter). |
| `valuePerByte` | | Current value (getter). |

## Types

### FleetPlugin

A plugin function, passed to [`extend()`](#extend).

```ts
type FleetPlugin = (context: FleetPluginContext) => void;
```

### FleetPluginContext

The object a plugin receives.

```ts
type FleetPluginContext = {
  addInputs: (inputs: OneOrMore<Box<Amount>>) => number;
  addDataInputs: (dataInputs: OneOrMore<Box<Amount>>, options?: CollectionAddOptions) => number;
  addOutputs: (outputs: OneOrMore<OutputBuilder>, options?: CollectionAddOptions) => number;
  burnTokens: (tokens: OneOrMore<TokenAmount<Amount>>) => void;
  setFee: (amount: Amount) => void;
};
```

| Member | Description |
| --- | --- |
| `addInputs` | Adds inputs and forces their inclusion. Returns the new number of candidate inputs. |
| `addDataInputs` | Adds data inputs. Returns the new count. |
| `addOutputs` | Adds outputs, optionally at `options.index`. Returns the new count. |
| `burnTokens` | Declares tokens to burn. Throws `NotAllowedTokenBurning` unless the builder allows burning from plugins. |
| `setFee` | Sets the miner fee. |

### Other Types

| Type | Definition |
| --- | --- |
| `ConfigureCallback` | `(settings: TransactionBuilderSettings) => void`, passed to [`configure()`](#configure). |
| `SelectorCallback` | `(selector: Omit<BoxSelector<Box<bigint>>, "select">) => void`, passed to [`configureSelector()`](#configureselector). |
| `CollectionLike<T>` | `{ toArray(): T[] }`. Any object accepted by [`from()`](#from) in place of an array. |
