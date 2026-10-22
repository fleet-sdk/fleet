# Documentation TODO

Open questions, suspected bugs, and outdated content found while writing these docs. The docs describe current behavior as it is, and flag surprising behavior to readers where it can cost them; items here need a maintainer decision.

This file is excluded from the built site.

## Suspected Bugs (Behavior Documented As-Is)

1. **`UndefinedCreationHeight` and `UndefinedMintingContext` messages are swapped** (`packages/core/src/errors/`). `UndefinedCreationHeight` says "Minting context is undefined…", and vice versa. The API reference describes each class by when it's thrown, not by its message.
2. **`validateAddress()` throws instead of returning `false`** for text that isn't base58, including `""` (`packages/core/src/models/utils.ts`). Docs show a `try`/`catch` wrapper. Is the throwing intended?
3. **`Collection.add(items, { index })` reverses the caller's array in place** (`items = items.reverse()` in `packages/common/src/models/collection.ts`). Passing an array with an index mutates it. Not documented; consider copying first.
4. **`MockChainParty.addBalance()`, `withBalance()`, `addUTxOs()`, and `withUTxOs()` return `MockChainParty`, not `this`.** `chain.newParty("A").addBalance(...)` loses the `KeyedMockChainParty` type needed for `signers`. Docs show funding in a separate statement. Consider returning `this`.
5. **`SigmaUSDBank` requires `AgeUSDBankBox`/`OracleBox` types**, while `AgeUSDBank` accepts `Box<Amount>`. Boxes from `ErgoGraphQLProvider` need a type assertion. Docs show the assertion. Consider widening the constructor.
6. **`ensureUTxOBigInt` picks the wrong overload when passed point-free** to `Array.prototype.map` (TypeScript selects the `BoxCandidate` overload). Docs use `(box) => ensureUTxOBigInt(box)`.
7. **`ErgoAddress` errors use plain `Error`** in several places (`fromPublicKey`, `fromHash`, ADH decoding), and all core error classes extend `Error` rather than `FleetError`, so their `name` is `"Error"`. Docs teach `instanceof`. Consider extending `FleetError` for consistent names.

## Exports That Are Used Publicly but Not Exported

These appear in public signatures but can't be imported by name. The docs describe them and say they aren't exported. Decide which should be exported or kept internal.

- `@fleet-sdk/core`: `NonStandardizedMinting` (thrown by `TransactionBuilder.build()`), `TransactionBuilderSettings`, `FleetPluginContext`, `ErgoBoxCandidate` (returned by `OutputBuilder.build()`), `ErgoUnsignedTransactionChain` (returned by `chain()`), `SelectionTarget`, `ISelectionStrategy`, `SelectorFunction`.
- `@fleet-sdk/compiler`: `CompilerOptions`, `CompilerOptionsForErgoTreeV0/V1`, `NamedConstantsMap`, `compilerDefaults`, `parseNamedConstantsMap`, `toSigmaConstant` (exported from `compiler.ts`, not from `index.ts`).
- `@fleet-sdk/serializer`: `STuple` constructor, `AvlTreeData`/`AvlTreeFlags` types (used by `SAvlTree`), `SConstructor`, `BigIntInput`, VLQ and zig-zag helpers.
- `@fleet-sdk/mock-chain`: `MockUTxOCollection` (type of `party.utxos`).
- `@fleet-sdk/babel-fees-plugin`: `BABEL_FEE_CONTRACT_TEMPLATE_HASH`, `BABEL_ERGOTREE_PREFIX`, `BABEL_ERGOTREE_SUFFIX` (defined in `constants.ts`, not exported). The template hash would let users query Babel boxes for all tokens via `templateHash`.

## Open Questions

1. **Tokens per box.** Fleet enforces `MAX_TOKENS_PER_BOX = 100`; docs.ergoplatform.com and EIP-4 say a box can hold up to 255 tokens (with a 4 KB box size limit). Is 100 a deliberate safety margin? The docs state Fleet's limit.
2. **Public GraphQL endpoints.** Examples use `https://gql.ergoplatform.com/` (and `https://graphql.erg.zelcore.io/` as a fallback example). Both answered queries when the docs were written. Confirm they're appropriate to recommend, or provide preferred endpoints.
3. **EIP-12 API surface.** The Wallet Interaction page follows what wallets inject (`ergoConnector.<wallet>.connect()`, `ergo.get_current_height()`, `ergo.get_utxos({ tokens })`), as the previous docs did. The draft EIP-12 text in [ergoplatform/eips#23](https://github.com/ergoplatform/eips/pull/23) differs (`ergo_request_read_access()`, `get_utxos(amount, token_id, paginate)`, no `get_current_height`). Confirm the documented surface against current Nautilus, and whether `get_balance("all")` (in the old docs) should be documented.
4. **Deprecation timeline.** Core's re-exported serializer constructors are marked "removed in v1.0.0". No timeline is stated for `parse()`, `SConstant#toBytes()`, `ErgoAddress.validate()`, `setContextVars()`, or `fromExtendedKey(options)`.
5. **`ErgoHDKey.fromMnemonic()` default path.** It returns the key at `m/44'/429'/0'/0`, whose address isn't one wallets display; the first wallet address is `deriveChild(0)`. The docs explain this prominently. Is that the intended default?
6. **`ISigmaProver.signTransaction()`** accepts `ErgoHDKey[]` while `Prover.signTransaction()` also accepts a `KeyMap`. Intended?
7. **Runtime support claims.** Packages declare `node >= 18`; CI tests Node 20 and 24, Bun, happy-dom, and edge-runtime. The old docs also claimed Deno support, which isn't tested; the new docs don't claim it.
8. **Example address.** Getting Started uses a real third-party mainnet address (`9gmLjaHb…`) as the `SENDER` placeholder so the example returns real data. Consider replacing it with a project-controlled address.
9. **Minimum box value source.** The primer's "360 nanoERG per byte" comes from `BOX_VALUE_PER_BYTE` and mock-chain's `BLOCKCHAIN_PARAMETERS.minValuePerByte` (mainnet parameters at height 1,283,632). No docs.ergoplatform.com page stating the rule was found. Link an authoritative source if one exists, and confirm the value is still current.
10. **Fee guidance.** The docs say 0.0011 ERG suffices for ordinary transactions and to pay more for large ones, without numbers. Is there a recommended formula (for example per input/output or per byte)?
11. **Old in-page anchors.** `/transaction-building#step-4-2-mint-a-token` and the other `#step-…` anchors from the old Transaction Building page no longer exist (minting moved to `/guide/tokens`). Wallet Interaction's `#step-1…#step-8` anchors were preserved. Add redirect anchors if external sites link to them.

## Outdated or Incorrect Content in the Previous Docs (fleet-sdk.github.io/docs)

1. **Token Burning** refers to `TransactionBuilder.BurnToken()`; the method is `burnTokens()`. It also says burning happens when a transaction "has fewer outputs than inputs"; it's about token *amounts*, not output counts.
2. **Transaction Building** says `mintToken()` sets EIP-4 registers but doesn't mention that this only happens when the output has no registers of its own.
3. **Transaction Building** says only `toPlainObject()` or `toEIP12Object()` follow `build()`, and doesn't cover features added since: `ensureInclusion`, `configureSelector`, plugins, `chain()`, `estimateMinBoxValue()`, `isolateErgOnChange()`.
4. **Home page** claims Deno compatibility, which isn't covered by CI.
5. **Wallet Interaction** links Nautilus at `capt-nemo429/nautilus-wallet`; the repository is now `nautls/nautilus-wallet`. It documents `ergo.get_balance("all")` returning an array; not verified against current wallets (not carried over).
6. **Transaction Building** links a StackBlitz example (`stackblitz.com/fork/typescript-q1t3hl`) that wasn't verified and isn't carried over.
7. **Site config** uses VitePress 1.4.3 and a `collapsible` sidebar option that VitePress doesn't support (the option is `collapsed`).
8. **Getting Started** shows no requirements and doesn't explain where `inputs` and `creationHeight` come from beyond a tip; the new page uses a runnable example with a blockchain provider.
9. The old docs don't mention `@fleet-sdk/wallet`, `serializer`, `compiler`, `mock-chain`, `blockchain-providers`, or the plugins.

## Manual Steps Before the Site Goes Live

1. **Enable GitHub Pages from Actions.** Settings → Pages → Source → "GitHub Actions". The site deploys to `https://fleet-sdk.github.io/fleet/` (`base: "/fleet/"` in `config.ts`).
2. **Allow `master` in the `github-pages` environment.** Settings → Environments → `github-pages` → deployment branches must include `master`, or `deploy-pages` is rejected.
3. **Publish the migration notice** from `docs/MIGRATION_NOTICE.md` on the old site (fleet-sdk/docs), optionally with the meta-refresh redirect it includes.
4. **Confirm the GraphQL endpoints** (see Open Questions 2).

## Tooling Caveats

- **Use pnpm 9 for lockfile changes.** CI pins pnpm 9 (`pnpm/action-setup`). pnpm 12 drops `overrides` from `pnpm-lock.yaml` and writes `allowBuilds` and `minimumReleaseAgeExclude` entries into `pnpm-workspace.yaml`, which breaks CI's `--frozen-lockfile` install. Run `npx -y pnpm@9 install` when changing dependencies. The working tree currently has such pnpm 12 entries in `pnpm-workspace.yaml`; drop them (`git checkout pnpm-workspace.yaml`) before committing.
- **The docs need Node 22 or later** (VitePress 2.0.0-alpha.20 uses Vite 8). The docs workflow uses Node 24. VitePress is a root devDependency, not a workspace package, so `pnpm -r build` on the Node 20 CI job doesn't touch it.
- **VitePress is pinned to an alpha.** Revisit the pin, and the `outline.label`, `lastUpdated.text`, and `collapsed` options in `config.ts`, when 2.0 is stable.

## Follow-Ups for the Docs Themselves

- Add a pull-request workflow that runs `pnpm docs:check` and `pnpm docs:build` without deploying.
- Consider generating API signature blocks from the type definitions, so they can't drift. The 225 hand-written signature blocks are checked only for member names (each must exist in the SDK source), not for parameter or return types.
- Add a logo and favicon (`docs/public/`) once branding assets are available.
- Publish the notice in `docs/MIGRATION_NOTICE.md` on the old site.
