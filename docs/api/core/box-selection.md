# Box Selection

`@fleet-sdk/core` · Guide: [Controlling Input Selection](/guide/input-selection)

## Classes

### BoxSelector

Selects boxes to reach a target amount of ERG and tokens. `TransactionBuilder` creates one internally; you configure it through [`configureSelector()`](/api/core/transaction-builder#configureselector) or use it directly.

```ts
class BoxSelector<T extends Box<bigint>> {
  constructor(inputs: T[]);
}
```

- **inputs**: candidate boxes with `bigint` amounts. Convert with [`ensureUTxOBigInt()`](/api/common#ensureutxobigint).

#### select()

Selects boxes for a target.

```ts
select(target: { nanoErgs?: bigint; tokens?: { tokenId: string; amount?: bigint }[] }): T[]
```

- **target.nanoErgs**: ERG to reach. If omitted and no tokens are given, all boxes are selected.
- **target.tokens**: tokens to reach. A token without `amount` selects every box holding it.
- **Returns** boxes forced by `ensureInclusion()` first, then those chosen by the strategy.
- **Throws** `InsufficientInputs` if the target can't be reached, and `DuplicateInputSelectionError` if a box is selected twice.

If a target token's ID equals the first candidate's box ID (a token being minted), that box is always included.

**Example**

```ts
import { ensureUTxOBigInt } from "@fleet-sdk/common";
import { BoxSelector } from "@fleet-sdk/core";

const selected = new BoxSelector(inputs.map((box) => ensureUTxOBigInt(box)))
  .orderBy((box) => box.creationHeight)
  .select({ nanoErgs: 2_000_000_000n });
```

#### defineStrategy()

Sets the selection strategy. Default: `AccumulativeSelectionStrategy`.

```ts
defineStrategy(strategy: ISelectionStrategy | SelectorFunction): BoxSelector<T>
```

- **strategy**: an object with a `select(inputs, target)` method, or a function with the same signature (wrapped in a `CustomSelectionStrategy`).

#### ensureInclusion()

Forces boxes into the selection regardless of the target.

```ts
ensureInclusion(predicate: (box: Box<bigint>) => boolean): BoxSelector<T>
ensureInclusion(boxIds: OneOrMore<BoxId>): BoxSelector<T>
ensureInclusion(filter: "all"): BoxSelector<T>
```

Box IDs accumulate across calls; a predicate (or `"all"`) replaces any previous predicate.

#### orderBy()

Sorts the candidates before the strategy runs. Forced boxes keep their original order.

```ts
orderBy(selector: (box: Box<bigint>) => string | number | bigint, direction?: "asc" | "desc"): BoxSelector<T>
```

- **direction**: default `"asc"`.

#### BoxSelector.buildTargetFrom()

Sums boxes or box candidates into a selection target.

```ts
static buildTargetFrom(boxes: Box<Amount>[] | BoxCandidate<Amount>[]): {
  nanoErgs: bigint;
  tokens: { tokenId: string; amount: bigint }[];
}
```

### AccumulativeSelectionStrategy

The default strategy. Walks the candidates in order, first adding boxes for each target token until its amount is reached, then adding boxes until the ERG target is reached.

```ts
class AccumulativeSelectionStrategy implements ISelectionStrategy {
  select(inputs: Box<bigint>[], target: SelectionTarget): Box<bigint>[];
}
```

### CherryPickSelectionStrategy

Like `AccumulativeSelectionStrategy`, but considers boxes with fewer distinct tokens first, to avoid carrying unrelated tokens into the change.

```ts
class CherryPickSelectionStrategy extends AccumulativeSelectionStrategy {}
```

**Example**

```ts
import { CherryPickSelectionStrategy, TransactionBuilder } from "@fleet-sdk/core";

new TransactionBuilder(height)
  .from(inputs)
  .configureSelector((selector) => selector.defineStrategy(new CherryPickSelectionStrategy()));
```

### CustomSelectionStrategy

Wraps a selection function as a strategy. `defineStrategy()` does this for you when given a function.

```ts
class CustomSelectionStrategy implements ISelectionStrategy {
  constructor(selector: (inputs: Box<bigint>[], target?: SelectionTarget) => Box<bigint>[]);
}
```

## Types

These types appear in the signatures above but aren't exported by name:

| Type | Definition |
| --- | --- |
| `SelectionTarget` | `{ nanoErgs?: bigint; tokens?: TokenTargetAmount<bigint>[] }` |
| `ISelectionStrategy` | `{ select(inputs: Box<bigint>[], target?: SelectionTarget): Box<bigint>[] }` |
| `SelectorFunction` | `(inputs: Box<bigint>[], target?: SelectionTarget) => Box<bigint>[]` |
