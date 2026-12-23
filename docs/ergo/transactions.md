---
description: "What a transaction contains, what makes it valid, miner fees, minimum box value, and storage rent."
---

# Transactions and Fees

A transaction spends boxes and creates new ones. This page covers what a transaction contains, the rules that make it valid, and the costs involved: miner fees, minimum box values, and storage rent.

**Assumed knowledge:** [Boxes, Registers, and Tokens](/ergo/boxes).

## What a Transaction Contains

| Part | Meaning |
| --- | --- |
| **Inputs** | Boxes being spent. Each comes with a *spending proof* (the signature or other proof required by the box's script) and an optional *context extension* of extra values for the script. |
| **Data inputs** | Boxes being read but not spent. Their scripts aren't run. |
| **Outputs** | New boxes being created. |

The **transaction ID** is the Blake2b-256 hash of the transaction's bytes with the spending proofs left out. Because proofs aren't part of the ID, the ID is known before anyone signs.

A transaction is atomic: it is accepted as a whole or rejected as a whole.

Read more: [Transactions](https://docs.ergoplatform.com/dev/protocol/transactions/) and [Transaction format](https://docs.ergoplatform.com/dev/protocol/tx/format/).

## The Rules a Valid Transaction Follows

For a transaction to be accepted:

1. **Every input must be unspent**, and its script must evaluate to true given the transaction and its proofs.
2. **ERG must balance exactly.** The ERG in the outputs equals the ERG in the inputs. Nothing is created or destroyed; the miner's fee is itself an output.
3. **Tokens can't be created**, except one new token whose ID equals the first input's box ID. Tokens can be destroyed: any amount in the inputs that is missing from the outputs is burned.
4. **Every output must hold at least the minimum box value** for its size.

Read more: [Composing transactions](https://docs.ergoplatform.com/dev/protocol/tx/composing/).

## Change

Because inputs are spent whole, a transaction almost always includes a **change** output that returns the unused ERG and tokens to the sender. Forgetting a token in the change burns it, which is why change calculation is one of the main things Fleet automates.

## Miner Fees

Miners are paid by an output locked by a well-known **fee contract**. The miner who includes the transaction in a block can spend that output. Fleet exports the fee contract's ErgoTree as `FEE_CONTRACT`.

The fee is set by you, not by an auction. Fleet's recommended minimum is **0.0011 ERG** (1,100,000 nanoERG), exported as `RECOMMENDED_MIN_FEE_VALUE`. Larger or more complex transactions may need more; see [Fees and Box Values](/best-practices/fees).

## Minimum Box Value

Every box must hold some ERG proportional to its size in bytes, so storing data on-chain isn't free. The rate is a network parameter (`minValuePerByte`), currently 360 nanoERG per byte on mainnet, and miners can change it by voting. Fleet exports the current rate as `BOX_VALUE_PER_BYTE`. A simple payment box is about 80 bytes, so its minimum is under 30,000 nanoERG; a box with many tokens or large registers needs more.

Fleet uses a round **0.001 ERG** (1,000,000 nanoERG, `SAFE_MIN_BOX_VALUE`) as a safe default for small boxes, and it can calculate the exact minimum for any output with `estimateMinBoxValue()`.

## Storage Rent

Ergo charges a fee on boxes that haven't moved for **four years**. After that period a miner may take a small fee from the box, about 0.14 ERG for a simple box. If the box's ERG can't cover the fee, the miner may spend it entirely, tokens included. Boxes that are spent regularly never pay rent. Rent became active at block 1,051,200 (July 2023).

This matters if you design contracts that are meant to sit untouched for years, or if you hold valuable tokens in a box with very little ERG.

Read more: [Storage rent](https://docs.ergoplatform.com/mining/rent/).

## How This Maps to Fleet SDK

| Ergo concept | In Fleet |
| --- | --- |
| Inputs | `TransactionBuilder.from()` |
| Data inputs | `TransactionBuilder.withDataFrom()` |
| Outputs | `TransactionBuilder.to()` with `OutputBuilder` |
| Change | `TransactionBuilder.sendChangeTo()` |
| Miner fee | `payFee()`, `payMinFee()`, `FEE_CONTRACT`, `RECOMMENDED_MIN_FEE_VALUE` |
| Minimum box value | `SAFE_MIN_BOX_VALUE`, `BOX_VALUE_PER_BYTE`, `estimateMinBoxValue()` |
| Unsigned transaction | `ErgoUnsignedTransaction`, returned by `build()` |
| Context extension | `ErgoUnsignedInput.setContextExtension()` ([Spending from Contracts](/guide/contract-interaction)) |

## Next Steps

- [Addresses and Networks](/ergo/addresses): where outputs are sent.
- [Building Transactions](/transaction-building): build one step by step.
