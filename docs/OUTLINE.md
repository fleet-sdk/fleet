# Fleet SDK Documentation Outline

This file is the source of truth for the site map. `docs/.vitepress/config.ts` mirrors it.
It is excluded from the built site (`srcExclude`).

Legend: `[kept]` marks slugs preserved from the previous site at `fleet-sdk.github.io/docs/`.

## Top navigation

| Item           | Target                                                                 |
| -------------- | ---------------------------------------------------------------------- |
| Guide          | `/guide/introduction`                                                  |
| Ergo Essentials| `/ergo/`                                                               |
| Cookbook       | `/cookbook/`                                                           |
| API            | `/api/`                                                                |
| More (menu)    | Best Practices, FAQ, Migration, Changelogs (GitHub), Contributing      |

## Sidebar: guide area (`/guide/`, `/ergo/`, `/cookbook/`, `/best-practices/`, root pages)

### Introduction
- `/guide/introduction` – What Fleet SDK is and isn't, who it is for, how the packages fit together
- `/getting-started` [kept] – Install, requirements, first transaction
- `/guide/ai-assistants` – Giving AI assistants the docs, and the rules they should follow

### Ergo Essentials
- `/ergo/` – What Ergo is and the eUTXO model
- `/ergo/boxes` – Boxes, registers, and tokens
- `/ergo/amounts` – Why amounts are integers, decimals as display metadata, converting at the edges
- `/ergo/transactions` – Transactions, fees, minimum box value, storage rent
- `/ergo/addresses` – Addresses and networks
- `/ergo/contracts` – ErgoScript, sigma protocols, blockchain context
- `/ergo/wallets` – Wallet standards (EIPs) and the dApp connector

### Essentials
- `/transaction-building` [kept] – Sending ERG: inputs, outputs, change, fees, build
- `/guide/tokens` – Sending and minting tokens
- `/token-burning` [kept] – Burning tokens
- `/guide/registers` – Storing data in registers
- `/guide/addresses` – Working with addresses and ErgoTrees
- `/wallet-interaction` [kept] – Signing with a browser wallet (EIP-12)

### Advanced
- `/guide/input-selection` – Controlling which boxes are spent
- `/guide/contract-interaction` – Spending from contracts: data inputs and context extensions
- `/guide/chaining-transactions` – Chaining dependent transactions
- `/guide/plugins` – Extending the builder with plugins
- `/guide/compiling-contracts` – Compiling ErgoScript and working with ErgoTrees
- `/guide/serialization` – Encoding and decoding Sigma data
- `/guide/keys-and-signing` – Keys, mnemonics, and signing without a wallet
- `/guide/blockchain-providers` – Reading the blockchain and submitting transactions
- `/guide/testing-contracts` – Testing contracts with a mock chain
- `/guide/crypto` – Hashing and encoding primitives

### Plugins
- `/guide/babel-fees` – Paying fees with tokens (Babel Fees)
- `/guide/ageusd` – Minting and redeeming SigmaUSD (AgeUSD)

### Cookbook
- `/cookbook/` – Index
- `/cookbook/send-erg` – Send ERG from a browser wallet
- `/cookbook/airdrop` – Pay many recipients in one transaction
- `/cookbook/mint-token` – Mint a fungible token
- `/cookbook/mint-nft` – Mint a picture NFT
- `/cookbook/burn-tokens` – Burn tokens from a wallet
- `/cookbook/register-data` – Store data on-chain and read it back
- `/cookbook/consolidate-utxos` – Consolidate small boxes
- `/cookbook/server-side-signing` – Sign and submit from a backend
- `/cookbook/babel-fee-payment` – Let users pay fees in tokens
- `/cookbook/time-locked-contract` – Write and test a time-locked contract

### Best Practices
- `/best-practices/security`
- `/best-practices/fees`
- `/best-practices/error-handling`
- `/best-practices/testing`

### More
- `/migration` – Migration and changelog
- `/faq` – FAQ and troubleshooting

## Sidebar: API reference (`/api/`)

- `/api/` – Overview and package index
- `@fleet-sdk/core`
  - `/api/core/transaction-builder` – `TransactionBuilder`, settings, plugin types
  - `/api/core/output-builder` – `OutputBuilder`, box value helpers, register types
  - `/api/core/box-selection` – `BoxSelector` and selection strategies
  - `/api/core/models` – `ErgoAddress`, `ErgoTree`, `ErgoBox`, `ErgoUnsignedInput`, `ErgoUnsignedTransaction`, `ErgoMessage`, collections
  - `/api/core/errors` – Errors, constants, re-exports, deprecated exports
- `/api/common` – `@fleet-sdk/common`
- `/api/crypto` – `@fleet-sdk/crypto`
- `/api/serializer` – `@fleet-sdk/serializer`
- `/api/wallet` – `@fleet-sdk/wallet` and `@fleet-sdk/wallet/wordlists`
- `/api/compiler` – `@fleet-sdk/compiler`
- `/api/mock-chain` – `@fleet-sdk/mock-chain`
- `/api/blockchain-providers` – `@fleet-sdk/blockchain-providers`
- `/api/babel-fees-plugin` – `@fleet-sdk/babel-fees-plugin`
- `/api/ageusd-plugin` – `@fleet-sdk/ageusd-plugin`

## Conventions

- Guide headings name the problem ("Sending ERG to Another Address"), in Title Case.
- At most two callouts per page, never adjacent. Use a "Caveats" section instead.
- Every guide and cookbook page ends with a "Next Steps" section.
- API entries: heading per export, then signature, parameters, returns, throws, example, related.
- Types are listed in tables whose first column is the type name in backticks.

## Example and Check Conventions (`pnpm docs:check`)

- Every ```` ```ts ```` block is type-checked against the SDK sources (`packages/*/src`).
- Examples may use the globals declared in `docs/.vitepress/scripts/prelude.d.ts`
  (`height`, `inputs`, `changeAddress`, the EIP-12 `ergo` / `ergoConnector` objects, `process.env`).
- **Imports:** a name is imported the first time a block on the page uses it. Later blocks on
  the same page may omit it; the checker re-adds imports seen earlier on the page and reports
  any SDK name used before it was imported (`[imports]`).
- **Independent blocks:** each block is checked as its own module by default. Pages whose
  examples build on each other declare `typecheck: cumulative` in their frontmatter, and all
  their blocks are checked together.
- **Opting out:** a block preceded by `<!-- no-typecheck -->` is skipped. Use it only for
  fragments that continue a previous block or illustrative diffs.
- **API pages:** only blocks right after an `**Example**` label are type-checked. Other blocks
  are signatures; every member name in them, and every `name(` in the first column of a
  table, must exist in the SDK source (`[signatures]`).
- **API coverage:** every public export needs a `##`–`####` heading or a table row starting
  with its name in backticks on its package's API page (`[api]`).
- **Callouts:** at most two per page, never adjacent (`[callouts]`).
- **Reachability:** every page must be linked from the nav or sidebar in `config.ts` (`[orphan]`).
- **Next Steps:** guide, Ergo Essentials, cookbook, and best-practices pages end with
  `## Next Steps` (`[next-steps]`).

## Markdown for AI Assistants

`pnpm docs:build` also writes `llms.txt`, `llms-full.txt`, and a `.md` version of every page
(`docs/.vitepress/scripts/llms.ts`). The build fails if a page can't be converted.

- **Index:** follows the sidebar in `config.ts`. Every page needs a double-quoted `description` in
  its frontmatter that says what the page is for; agents use it to choose which pages to read.
- **Rules:** the rules at the top of `llms.txt` are the "Rules for Agents" section of
  `/guide/ai-assistants`. Edit them there.
- **Components:** a new diagram component needs a text version in `renderComponent()`.

## Diagrams

- Use the theme components in `docs/.vitepress/theme/components/` instead of ASCII art in ```` ```text ```` blocks:
  `<TransactionFlow>` (inputs → transaction → outputs; boxes take `title`, `value`, optional `note` and
  `tone: "brand" | "muted"`) and `<PackageLayers />` (the package dependency layers).
- Style diagrams only with VitePress theme variables (`--vp-c-*`) so they follow light and dark mode.
