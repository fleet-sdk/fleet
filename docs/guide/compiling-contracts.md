---
description: "Compile ErgoScript with `compile()`, inject constants, and adjust the resulting `ErgoTree`."
typecheck: cumulative
---

# Compiling Contracts

To lock funds in a contract, you need its ErgoTree. This page shows how to compile ErgoScript with `@fleet-sdk/compiler`, inject values at compile time, and adjust compiled contracts with the `ErgoTree` class.

**Assumed knowledge:** [Contracts and ErgoScript](/ergo/contracts) and [Storing Data in Registers](/guide/registers).

::: code-group

```bash [npm]
npm install @fleet-sdk/compiler
```

```bash [pnpm]
pnpm add @fleet-sdk/compiler
```

```bash [yarn]
yarn add @fleet-sdk/compiler
```

```bash [bun]
bun add @fleet-sdk/compiler
```

:::

The compiler runs the reference [Sigma.js](https://github.com/ergoplatform/sigmastate-interpreter) implementation, which is several megabytes. Compile in build scripts, servers, and tests, and ship the resulting ErgoTree hex to browsers instead of the compiler.

## Compiling a Script

Suppose you're writing a savings vault: funds can only be withdrawn after block 1,500,000. `compile()` takes the script and returns an `ErgoTree`:

```ts
import { compile } from "@fleet-sdk/compiler";

const tree = compile("sigmaProp(HEIGHT > 1500000)");

tree.toHex(); // the ErgoTree as hex, for boxes and providers
tree.toAddress().encode(); // the P2S address
```

An `ErgoTree` can be passed straight to `OutputBuilder` to lock funds in the contract:

```ts
import { OutputBuilder } from "@fleet-sdk/core";

const deposit = new OutputBuilder(5_000_000_000n, tree);
```

Compilation errors, such as a type mismatch or an unknown identifier, throw with the compiler's message.

## Injecting Values at Compile Time

Hardcoding values works for a demo, but a real vault needs a deadline and an owner chosen per user. Refer to them by name in the script and supply them in `map`:

```ts
import { ErgoAddress } from "@fleet-sdk/core";
import { SGroupElement, SInt, SSigmaProp } from "@fleet-sdk/serializer";

const [ownerKey] = ErgoAddress.fromBase58("9iPgSVU3yrRnTxtJC6hYA7bS5mMqZtjeJHrT3fNdLV7JZVpY5By").getPublicKeys();

const vault = compile("sigmaProp(HEIGHT > deadline) && owner", {
  map: {
    deadline: SInt(1_500_000),
    owner: SSigmaProp(SGroupElement(ownerKey))
  }
});
```

Named constants accept the same Sigma constants you use for [registers](/guide/registers), or their hex encoding.

## Choosing Compiler Options

| Option | Default | Meaning |
| --- | --- | --- |
| `version` | `1` | ErgoTree version, from 0 to 3, written in the header. Versions above 0 always include the tree size. |
| `segregateConstants` | `true` | Store constants in a separate list instead of inline, so they can be replaced later without recompiling. |
| `includeSize` | `false` | Version 0 only: include the tree size in the header. |
| `network` | `"mainnet"` | `"mainnet"`, `"testnet"`, or a `Network` value. The network used when the script refers to addresses (`PK("9…")`) and for the returned tree's default address encoding. |
| `map` | `{}` | Named constants, as above. |

## Reusing a Contract with Different Values

Compiling for every user is slow and requires the compiler at runtime. With segregated constants (the default), you can compile once and swap constant values later. Constants are numbered in the order they appear in the compiled tree:

```ts
import { ErgoTree } from "@fleet-sdk/core";

const template = new ErgoTree(vault.toHex());
template.constants.map((constant) => constant.type.toString()); // ["SInt", "SSigmaProp"]

const nextYearVault = template.replaceConstant(0, SInt(1_750_000)); // [!code focus]
```

`replaceConstant()` checks that the new value has the same type as the old one and throws if it doesn't. It changes the tree in place and returns it.

The part of the tree without constants, `template`, is the same for every instance of the contract. Its hash is the *template hash* that indexers use to find all boxes of one contract type; see [`BoxWhere.templateHash`](/api/blockchain-providers#boxwhere).

### Replacing Constants by Name

Trees compiled elsewhere, such as by the `ergoc` command-line compiler, can carry constant names in a JSON description. Load them with `ErgoTree.from()` and replace constants by name instead of by position:

```ts
const named = ErgoTree.from({
  header: "19",
  expressionTree: "d191a37300",
  constants: [{ value: "04c801", type: "SInt", name: "deadline" }]
});

named.replaceConstant("deadline", SInt(1_750_000));
```

## Next Steps

- [Testing Contracts](/guide/testing-contracts): run transactions against your contract.
- [Serializing Sigma Data](/guide/serialization): the type system behind constants.
- [`compile()` reference](/api/compiler) and [`ErgoTree` reference](/api/core/models#ergotree).
