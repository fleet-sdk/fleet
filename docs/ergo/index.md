---
description: "Primer on Ergo and the eUTXO model: boxes are spent and created, not accounts updated."
---

# Ergo and the eUTXO Model

This section is a short primer on the parts of the Ergo blockchain you'll touch when writing off-chain code. Each page summarizes a concept in plain language, links to the [Ergo documentation](https://docs.ergoplatform.com/) for depth, and ends with how the concept maps to Fleet SDK.

**Assumed knowledge:** a general idea of what a blockchain and a transaction are. No Ergo experience is needed.

## What Ergo Is

Ergo is a proof-of-work blockchain built for programmable money and decentralized finance. Its contracts are written in ErgoScript and enforced by *sigma protocols*, a family of zero-knowledge proofs that make conditions like "Alice **or** Bob may spend this" or "any 2 of these 3 keys" native to the chain. Ergo also charges [storage rent](/ergo/transactions#storage-rent) on boxes left untouched for years, which keeps the state small.

For the project's own overview, see [What is Ergo?](https://docs.ergoplatform.com/what-is-ergo/). This section follows the terminology of the [Ergo glossary](https://docs.ergoplatform.com/glossary/).

## Accounts Versus Boxes

On an account-based chain, your balance is a number stored under your address, and a transfer subtracts from one number and adds to another.

Ergo doesn't keep balances. It keeps a set of **unspent boxes**. Each box holds some ERG, optionally some tokens and data, and a script that decides who may spend it. Your "balance" is the sum of the boxes your key can unlock.

A transaction **consumes** whole boxes and **creates** new ones. You can't spend half a box: to pay 1 ERG out of a 5 ERG box, a transaction spends the entire box and creates two new ones, 1 ERG for the recipient and about 4 ERG back to you as **change** (minus the miner's fee).

<TransactionFlow
  caption="Paying 1 ERG from a 5 ERG box: the whole box is spent, and the rest comes back as change."
  :inputs='[{ "title": "Box A", "value": "5 ERG", "note": "owner: you" }]'
  :outputs='[
    { "title": "Recipient", "value": "1 ERG" },
    { "title": "Miner fee", "value": "0.0011 ERG", "tone": "muted" },
    { "title": "Change", "value": "3.9989 ERG", "note": "owner: you", "tone": "brand" }
  ]'
/>

This is the **UTXO** (unspent transaction output) model used by Bitcoin.

## What the "e" Adds

Ergo extends UTXO, hence **eUTXO**, in ways that make contracts practical:

- **Boxes carry data and tokens.** Besides ERG, a box can hold [tokens](/ergo/boxes#tokens) and up to six typed [registers](/ergo/boxes#registers) of data.
- **Scripts can see the whole transaction.** A box's script can inspect every input and output, so it can require that "the output at index 0 pays the seller at least 10 ERG".
- **Boxes can be read without being spent.** A transaction can reference *data inputs*, boxes whose contents a script can read while leaving them in place. Oracles publish prices this way.

## Why This Model Matters to You

Because a transaction lists exactly which boxes it spends and creates, its outcome is fixed before it reaches the network. If any input has already been spent when the transaction arrives, it is rejected as a whole; it never half-executes or does something different from what the user signed. Validation cost is bounded, so there is no gas auction.

The trade-off is that your off-chain code does more of the work: it must pick input boxes, make the amounts balance, and create change. Doing this by hand is error-prone. Leave out a token in the change and it is gone forever.

For the model in depth, see [eUTXO](https://docs.ergoplatform.com/dev/protocol/eutxo/) and the [data model overview](https://docs.ergoplatform.com/dev/data-model/data-model/).

## How This Maps to Fleet SDK

| Ergo concept | In Fleet |
| --- | --- |
| Unspent box | The `Box` type from `@fleet-sdk/common`; the `ErgoBox` class in `@fleet-sdk/core` |
| Choosing inputs | `TransactionBuilder.from()` plus automatic [input selection](/guide/input-selection) |
| New box | `OutputBuilder` |
| Change | `TransactionBuilder.sendChangeTo()` creates it for you |
| Data inputs | `TransactionBuilder.withDataFrom()` |

[Building Transactions](/transaction-building) walks through each of these.

## Next Steps

- [Boxes, Registers, and Tokens](/ergo/boxes): what a box contains.
- [Transactions and Fees](/ergo/transactions): the rules every transaction must follow.
