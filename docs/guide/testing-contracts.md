---
description: "Execute transactions against contracts in unit tests with `MockChain`."
typecheck: cumulative
---

# Testing Contracts

A transaction that builds without errors can still be rejected by the network if it doesn't satisfy a contract. `@fleet-sdk/mock-chain` lets you run transactions against real contract logic in your test runner, with simulated parties, balances, and block heights, so you find out before anyone signs.

**Assumed knowledge:** [Compiling Contracts](/guide/compiling-contracts) and a test runner such as [Vitest](https://vitest.dev/).

::: code-group

```bash [npm]
npm install --save-dev @fleet-sdk/mock-chain @fleet-sdk/compiler
```

```bash [pnpm]
pnpm add -D @fleet-sdk/mock-chain @fleet-sdk/compiler
```

```bash [yarn]
yarn add -D @fleet-sdk/mock-chain @fleet-sdk/compiler
```

```bash [bun]
bun add -d @fleet-sdk/mock-chain @fleet-sdk/compiler
```

:::

## How the Mock Chain Works

A `MockChain` tracks a height, a timestamp, and a set of **parties**. Each party has an address and a list of unspent boxes. When you `execute()` a transaction, the chain:

1. signs it with the keys of the parties involved, using the reference Sigma.js interpreter, which evaluates every input's contract exactly as a node would;
2. if it's valid, removes the spent boxes from their owners and gives each new box to the party whose ErgoTree matches;
3. advances one block.

If a contract rejects the transaction, nothing changes.

## Setting Up Parties

`newParty()` without arguments creates a **keyed** party, a simulated user with a random private key. Give it a name for readable logs, and fund it with `addBalance()`:

```ts
import { MockChain } from "@fleet-sdk/mock-chain";

const chain = new MockChain({ height: 1_000 });

const alice = chain.newParty("Alice");
const bob = chain.newParty("Bob");

alice.addBalance({ nanoergs: 10_000_000_000n });
```

`addBalance()` returns the party, so you can also create and fund one in a single expression: `chain.newParty("Alice").addBalance({ nanoergs: 10_000_000_000n })`.

Contracts are **non-keyed** parties: they have an ErgoTree instead of a key, so the mock chain can track boxes they hold:

```ts
import { compile } from "@fleet-sdk/compiler";
import { SGroupElement, SInt, SSigmaProp } from "@fleet-sdk/serializer";

const timeLock = compile("sigmaProp(HEIGHT > deadline) && recipient", {
  map: { deadline: SInt(1_100), recipient: SSigmaProp(SGroupElement(bob.key.publicKey)) }
});

const vault = chain.newParty({ name: "Vault", ergoTree: timeLock.toHex() });
```

## Executing a Transaction

Build transactions from party data and execute them. `execute()` returns `true` on success and throws the interpreter's error on failure:

```ts
import { OutputBuilder, TransactionBuilder } from "@fleet-sdk/core";

const deposit = new TransactionBuilder(chain.height)
  .from(alice.utxos)
  .to(new OutputBuilder(5_000_000_000n, timeLock))
  .sendChangeTo(alice.address)
  .payMinFee()
  .build();

chain.execute(deposit, { signers: [alice] });

vault.balance; // { nanoergs: 5000000000n, tokens: [] }
```

`signers` limits which keys may sign. Without it, every keyed party's key is available, which can hide bugs where the wrong person can spend a box.

## Testing That a Contract Rejects Something

The most valuable contract tests check what must *not* happen. Pass `throw: false` to get `false` instead of an exception:

```ts
import { expect, it } from "vitest";

it("keeps funds locked until the deadline", () => {
  const withdraw = () =>
    new TransactionBuilder(chain.height)
      .from(vault.utxos)
      .to(new OutputBuilder(4_998_900_000n, bob.address))
      .payMinFee()
      .build();

  expect(chain.execute(withdraw(), { signers: [bob], throw: false })).toBe(false);

  chain.jumpTo(1_101);
  expect(chain.execute(withdraw(), { signers: [bob] })).toBe(true);
  expect(bob.balance.nanoergs).toBe(4_998_900_000n);
});
```

The withdrawal is rebuilt after `jumpTo()` so it uses the new height. `newBlock()` and `newBlocks(n)` advance the chain by smaller steps; each block adds two minutes to the timestamp.

## Seeing What Changed

Pass `log: true` to print each party's balance before and after a transaction, or the reason it failed. Register token metadata so the log shows names and decimals instead of IDs:

```ts
chain.assetsMetadata.set("nanoerg", { name: "ERG", decimals: 9 });

chain.execute(deposit, { signers: [alice], log: true });
```

Tokens minted through `mintToken()` are added to the metadata automatically.

## Resetting Between Tests

Reuse one chain across tests and reset it in `beforeEach`. `clearUTxOSet()` empties every party's boxes; `reset()` also restores the starting height and timestamp, and `reset({ clearParties: true })` removes the parties too.

## Caveats

- **Height moves on its own.** Contracts see `HEIGHT` equal to `chain.height`, and each successful `execute()` mines a block, so it then increases by one. Build transactions with the current `chain.height` right before executing them.
- **Boxes for unknown ErgoTrees disappear.** Outputs whose ErgoTree doesn't belong to any party, such as the miner fee, aren't tracked. Add a non-keyed party for any contract whose boxes you want to inspect.
- **The mock chain is heavy.** It loads Sigma.js, so keep it in development dependencies.

## Next Steps

- [Test a Time-Locked Contract](/cookbook/time-locked-contract): the full example in one file.
- [Testing](/best-practices/testing): what to test and how to structure it.
- [`@fleet-sdk/mock-chain` reference](/api/mock-chain).
