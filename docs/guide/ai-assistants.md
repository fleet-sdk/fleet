---
description: "How to give AI assistants these docs as Markdown, and the rules agents should follow when using Fleet."
---

# Using AI Assistants

Coding assistants often know Fleet only from old examples, so they suggest deprecated imports, `number` amounts, or methods that don't exist. This page shows how to give an assistant the current documentation, and lists the rules it should follow.

## Giving an Assistant the Documentation

These docs are also published as plain Markdown, generated from the same sources as the site:

| File | Contents | Use it when |
| --- | --- | --- |
| [`llms.txt`](https://fleet-sdk.github.io/fleet/llms.txt) | The rules below and an index of every page | The assistant can open links; it reads only the pages it needs |
| [`llms-full.txt`](https://fleet-sdk.github.io/fleet/llms-full.txt) | Every page in one file | The assistant can't open links, or you're adding the docs to a project or search index |
| Any page's address plus `.md` | That page, such as [`/guide/tokens.md`](https://fleet-sdk.github.io/fleet/guide/tokens.md) | You want to paste a single page into a chat |

For section overviews, whose address ends in a slash, add `index.md` instead, as in [`/ergo/index.md`](https://fleet-sdk.github.io/fleet/ergo/index.md).

## Adding Fleet to Your Project's Instructions

Agents that work in your repository read an instructions file, such as `AGENTS.md` or `CLAUDE.md`. Point it at the index:

```md
## Fleet SDK

This project uses Fleet SDK (`@fleet-sdk/*`) to build Ergo transactions.
Before writing or changing code that uses it, read https://fleet-sdk.github.io/fleet/llms.txt,
follow its rules, and open the pages it lists for the task at hand.
```

## Rules for Agents

- **Check the installed version.** These docs describe the version in [Upgrading to 0.13](/migration#upgrading-to-0-13), which also says which npm tag installs it. Use the same tag for every `@fleet-sdk/*` package.
- **Don't guess APIs.** The [API reference](/api/) lists every public export. If a name isn't there, it isn't public.
- **Start from a recipe.** The [Cookbook](/cookbook/) has complete, type-checked solutions for common tasks.
- **Know what examples leave out.** `height`, `inputs`, and `changeAddress` are values you must supply, and imports appear only the first time a page uses a name. See [How to Read the Examples](/getting-started#how-to-read-the-examples).
- **Use `bigint` or numeric strings for amounts, never `number`.** ERG amounts are in nanoERG (1 ERG = `1_000_000_000n`), and token amounts are in the token's smallest unit. See [Amounts and Decimals](/ergo/amounts).
- **Import register types from `@fleet-sdk/serializer`,** such as `SInt` and `SColl`. The copies in `@fleet-sdk/core` are deprecated, as are the other APIs in [Replacing Deprecated APIs](/migration#replacing-deprecated-apis).
- **Set change and a fee.** Call `sendChangeTo()` and `payMinFee()` or `payFee()` before `build()`.
- **Never add `burnTokens()` or allow burning to silence an error.** `NotAllowedTokenBurning` usually means `sendChangeTo()` is missing. Burning is permanent, so do it only when the user asks for it.
- **Pass signers the right shape.** Browser wallets need `transaction.toEIP12Object()`. Fleet's `Prover` takes the `ErgoUnsignedTransaction` itself.
- **Derive the address key.** `ErgoHDKey.fromMnemonic()` returns the parent of the wallet's addresses; `deriveChild(0)` is the first address.
- **Check the network as well as the address.** `validateAddress()` accepts both mainnet and testnet addresses. See [Checking an Address Before Using It](/guide/addresses#checking-an-address-before-using-it).
- **Test contracts before using them.** `build()` doesn't run contracts. Execute the transaction on a [`MockChain`](/guide/testing-contracts), including cases that must fail.
- **Keep secrets and funds safe.** Don't put a mnemonic or private key in source code, logs, or prompts, and don't sign or submit a mainnet transaction unless the user has approved it.

## Reviewing Generated Code

A transaction that builds can still pay the wrong person. Before you sign anything an assistant wrote, check the recipients, amounts, and burned tokens on the built transaction, as described in [Signing Something Different from What You Showed](/best-practices/security#signing-something-different-from-what-you-showed).

## Next Steps

- [Cookbook](/cookbook/): complete solutions to give an assistant as a starting point.
- [Security](/best-practices/security): the mistakes that cost users funds.
- [Testing](/best-practices/testing): verify generated code without touching the blockchain.
