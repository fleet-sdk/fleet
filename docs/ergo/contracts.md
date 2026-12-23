---
description: "How ErgoScript contracts are written, what they can see, and how they are satisfied."
---

# Contracts and ErgoScript

Every box on Ergo is protected by a script. This page explains how those scripts are written, what they can see, and how they're satisfied.

**Assumed knowledge:** [Transactions and Fees](/ergo/transactions) and [Addresses and Networks](/ergo/addresses).

## ErgoScript and ErgoTree

**ErgoScript** is Ergo's contract language. Its syntax is a small, immutable subset of Scala: there are no mutable variables, and a contract is an expression built from conditions joined with `&&` and `||`. It is intentionally not Turing complete, so the cost of evaluating any script is bounded and known in advance. Longer-running logic is spread across several transactions instead.

ErgoScript is compiled to **ErgoTree**, a compact binary form stored in a box's `R1` register. The chain only ever sees ErgoTree.

A simple contract that lets anyone spend the box after block 2,000,000, as long as the transaction pays at least 1 ERG to `ownerPk` (a public key supplied when the script is compiled):

```scala
{
  val deadlinePassed = HEIGHT > 2000000
  val paysOwner = OUTPUTS.exists { (box: Box) =>
    box.propositionBytes == ownerPk.propBytes && box.value >= 1000000000L
  }
  sigmaProp(deadlinePassed && paysOwner)
}
```

Read more: [ErgoScript](https://docs.ergoplatform.com/dev/scs/ergoscript/) and [key concepts](https://docs.ergoplatform.com/dev/scs/ergoscript/ergoscript-key-concepts/).

## What a Contract Can See

When a box is spent, its script runs with access to the **blockchain context**:

| Value | Meaning |
| --- | --- |
| `SELF` | The box being spent |
| `INPUTS` | All boxes spent by the transaction, including `SELF` |
| `OUTPUTS` | All boxes the transaction creates |
| `CONTEXT.dataInputs` | Boxes the transaction reads without spending |
| `HEIGHT` | The height of the block being validated |
| `CONTEXT.headers` | The last 10 block headers |
| `CONTEXT.preHeader` | Information about the block being built |
| `getVar[T](id)` | A value from the spending input's context extension |

Because a script sees the outputs, it can enforce what the transaction *does*, for example that a sale pays the seller or that a box's state is carried forward. Off-chain code must therefore construct transactions in exactly the shape a contract expects, including output order and register contents.

Read more: [Blockchain context](https://docs.ergoplatform.com/dev/scs/blockchain-context/).

## Sigma Protocols: Proving, Not Just Signing

A script doesn't return a plain boolean. It reduces to a **sigma proposition**, a statement about who must prove what. The simplest is "prove knowledge of the secret key for this public key", which is what a P2PK address means. Propositions compose:

- `alicePk || bobPk`: either Alice or Bob can spend.
- `alicePk && bobPk`: both must sign.
- `atLeast(2, Coll(alicePk, bobPk, carolPk))`: any two of three.

The signer (the *prover*) produces a proof for the whole proposition at once. In the "Alice or Bob" case, the proof doesn't reveal which of them signed. These proofs are built on [sigma protocols](https://docs.ergoplatform.com/crypto/), a family of zero-knowledge proofs.

## How This Maps to Fleet SDK

| Ergo concept | In Fleet |
| --- | --- |
| Compiling ErgoScript | `compile()` in `@fleet-sdk/compiler` ([Compiling Contracts](/guide/compiling-contracts)) |
| ErgoTree | `ErgoTree` class: inspect constants, replace them, convert to an address |
| Context extension | `ErgoUnsignedInput.setContextExtension()` ([Spending from Contracts](/guide/contract-interaction)) |
| Data inputs | `TransactionBuilder.withDataFrom()` |
| Proving a simple key | `Prover` in `@fleet-sdk/wallet` ([Keys and Signing](/guide/keys-and-signing)) |
| Running contracts in tests | `MockChain` in `@fleet-sdk/mock-chain` ([Testing Contracts](/guide/testing-contracts)) |

Fleet's own `Prover` creates proofs for single public keys (`proveDlog`) only. For more complex propositions in tests, `@fleet-sdk/mock-chain` uses the reference Sigma.js interpreter.

## Next Steps

- [Wallets and Standards](/ergo/wallets): how dApps reach the user's keys.
- [Compiling Contracts](/guide/compiling-contracts): turn ErgoScript into an ErgoTree with Fleet.
