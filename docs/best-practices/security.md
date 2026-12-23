---
description: "The mistakes that cost users funds, and the practice that prevents each one."
---

# Security

Off-chain code decides what users are asked to sign. Mistakes here don't cause an error message; they cause signed transactions that do something other than what the user intended. This page lists the problems that cost users funds, with the practice that prevents each one.

**Assumed knowledge:** [Building Transactions](/transaction-building) and [Wallet Interaction](/wallet-interaction).

## Sending to the Wrong Network or a Mistyped Address

`validateAddress()` catches typos through the checksum, but a testnet address passes it. Check the network explicitly. See [Checking an Address Before Using It](/guide/addresses#checking-an-address-before-using-it).

## Trusting Box Data You Didn't Create

Anyone can create a box at any address, with any tokens and registers. A box that "looks like" an oracle, a Babel box, or a guestbook entry may have been crafted to mislead your application.

- Identify protocol boxes by a unique **NFT** they hold, as with the SigmaUSD bank and oracle, not by address or register contents alone.
- Check register **types**, not just presence. `decodeAs()` returns `undefined` for any type but the one you expect. It doesn't check the contents, such as the length of a collection; see [Reading a Register Value](/guide/registers#reading-a-register-value).
- Use the protocol's own validators where they exist, such as `isValidBabelBox()`.
- To check that a box's data matches its ID, use `ErgoBox.validate(box)`, which recomputes the ID from the contents.

The [blockchain provider](/guide/blockchain-providers) you choose decides which boxes you see. Use one you operate or trust for anything that moves value.

## Signing Something Different from What You Showed

Users approve what your interface tells them, then click through the wallet prompt. Build the transaction first, and describe it from the built object:

- `transaction.outputs` lists every box created, including the fee and change.
- `transaction.burning` lists tokens that would be destroyed.
- `transaction.change` shows what returns to the user.

Fleet refuses to burn tokens you didn't declare, and refuses to burn ERG at all, but it can't know whether an output's recipient or amount is what the user meant.

## Leaking Keys

A mnemonic or private key in source code, logs, error reports, or a browser bundle gives away every box it controls. Load secrets from a secret store at runtime, never print an `ErgoHDKey`, and keep hot wallets funded with only what the next operations need. In browsers, let the user's wallet sign; don't handle their keys at all. `ErgoHDKey.wipePrivateData()` removes the private key from an object once you no longer need it.

Use `randomBytes()` from `@fleet-sdk/crypto` for anything secret. `Math.random()` is predictable.

## Contracts That Accept More Than You Expect

`build()` checks balances and Fleet's own rules. It doesn't evaluate contracts. A transaction can build successfully and still be rejected by the network, or, worse, a contract can accept transactions you didn't anticipate. Test contracts with [`@fleet-sdk/mock-chain`](/guide/testing-contracts), including transactions that must fail.

## Next Steps

- [Fees and Box Values](/best-practices/fees): avoid transactions that fail or overpay.
- [Handling Errors](/best-practices/error-handling): fail safely and explain why.
