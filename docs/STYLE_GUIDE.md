# Documentation Style Guide

How to write and change the pages in `docs/`, for people and AI agents alike. It isn't published on the site.
[`OUTLINE.md`](OUTLINE.md) holds the site map: which pages exist and what each one covers.

Rules marked with a tag such as `[callouts]` are enforced by `pnpm docs:check`, which prints that tag when they fail.
The rest rely on you and your reviewer.

The principles and many of the writing rules are adapted from the
[Vue Docs Writing Guide](https://github.com/vuejs/docs/blob/main/.github/contributing/writing-guide.md) by the Vue
documentation contributors, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Where the two
differ, follow this one.

## Principles

- **Undocumented means unfinished.** A feature isn't done until its docs are.
- **Protect the reader's attention.** Readers start with a limited amount and stop learning when it runs out. Long
  sentences, several new concepts at once, and abstract examples use it up; small steps and familiar examples save it.
- **Beware the curse of knowledge.** Recall what you needed to know, and what you misunderstood, when you first met the
  concept. Start there.
- **Problem first, then solution.** Say why someone would need a feature before showing how it works, so readers can tell
  whether it matters to them.
- **Teach the most useful thing first.** Order pages and sections by how much they let the reader do for the effort.
- **Treat a hard explanation as an API problem.** If something is difficult to document, raise it while the API can still
  change.

## Changing the Docs

1. **Find every page the change touches.** Search `docs/` for the API name and for the behavior in words. A changed
   API usually affects its API page, a guide, and sometimes a recipe, the FAQ, or `migration.md`.
2. **Read a neighboring page of the same kind**, then edit. Good models:
   [guide](guide/tokens.md), [concept](ergo/amounts.md), [recipe](cookbook/mint-token.md),
   [best practice](best-practices/fees.md), [API reference](api/core/output-builder.md).
3. **Confirm each claim against the source or by running it**: defaults, thrown errors, limits, and the values shown in
   comments. The checker compiles examples; it doesn't run them or read prose.
4. **Run `pnpm docs:check` and `pnpm docs:build`.** Both must pass. For visual changes, also look at the page in light
   and dark mode with `pnpm docs:dev`.

When you add, move, or remove a page, update `OUTLINE.md` and the sidebar in `.vitepress/config.ts` together `[orphan]`,
and link to the page from at least one related page.

Keep docs changes small and focused, and proofread them before asking for a review. When a reader reports confusion,
assume something is wrong with the page, even if the fix they suggest isn't the right one.

## What to Document

- **Describe intended behavior.** If you find a bug while writing, fix it or report it; don't turn it into a warning or a
  "common mistakes" section. The exception is a released bug that can cost users funds, which goes in `migration.md`.
- **Describe the current version only.** What changed between versions, and how to upgrade, belongs in `migration.md`.
- **Explain each concept once.** Give it a home page, usually under `/ergo/`, and link there from everywhere else. For
  example, only [Amounts and Decimals](ergo/amounts.md) explains why amounts are integers.
  Repeat a sentence where the reader needs it to continue, not the whole explanation.
- **Keep helpers out of unrelated examples.** An example about tokens shows tokens, not amount formatting.
- **Leave deprecated APIs out of guides and recipes.** Their API entry starts with "**Deprecated.**", says when they'll
  be removed, and links to the replacement in `migration.md`.
- **Name only maintained third-party tools**, and link to the official source (EIPs, Ergo docs) for protocol facts.

### How Deep to Go

| Section | Goal |
| --- | --- |
| Getting Started | A working transaction within minutes, with only the concepts it needs |
| Essentials | The small part of Fleet that covers most use cases. A smooth read matters more than completeness |
| Advanced guides | Less common tasks, in more detail |
| Cookbook | Real tasks, for readers who already know the essentials |
| API reference | Everything, in entries that are quick to scan. Not meant to be read from top to bottom |

In Essentials, link to advanced or API pages sparingly, and say what the link is for, so first-time readers know whether
they can skip it. The sidebar groups in `OUTLINE.md` show which section a page belongs to.

## Voice

- Write for a TypeScript developer who may be new to Ergo. Define an Ergo term, or link to its concept page, the first
  time a page uses it.
- Address the reader as "you", in the present tense and active voice. Name the actor: "`build()` throws", "the wallet
  signs", "Fleet selects".
- Say what happens and why it matters: "Every box must hold some ERG, even one that exists only to carry tokens."
- Be exact: name the error class, the unit, and the limit. "Adding a 101st throws `MaxTokensOverflow`", not "adding too
  many may fail".
- Introduce one new concept at a time, in text and in code.
- Prefer plain words to jargon: "a function that returns a function", not "a higher-order function".
- Show, don't tell. Put the code on the page instead of describing it in words.
- Justify advice with the problem it prevents, not with "because it's a best practice".
- Keep paragraphs to one idea, usually one to three sentences. Contractions are fine.
- Skip marketing words ("powerful", "seamless") and words that judge difficulty ("simply", "just", "easy",
  "obviously"). "Just" is fine when it means "a moment ago" or "exactly".
- Leave out humor, pop culture references, and emojis. They don't translate well.
- Spell words out in prose and in example code (`message`, not `msg`), unless an API uses the abbreviation.
- Use the Oxford comma: "a, b, and c".
- Use a comma, colon, or parentheses instead of an em dash. In prose, write "such as" instead of "e.g.".
- Use American spelling.

### Terms

| Write | Notes |
| --- | --- |
| box | "UTXO" only when explaining the model or matching an API name |
| nanoERG, base unit | The smallest unit of ERG and of a token |
| miner fee | Not "gas" |
| ErgoTree, ErgoScript, eUTXO, EIP-12 | Exactly this casing |
| Fleet, Fleet SDK | "Fleet" is fine after the first mention |
| npm, pnpm, Node.js, other projects | Spelled the way the project spells its own name |

## Page Structure

Every page except the home page starts with a double-quoted `description` in its frontmatter. It says what the page is
for in one sentence, and AI agents use it to choose which pages to read, so be specific. The build fails without it.

```md
---
description: "Send tokens in outputs, and mint new ones with EIP-4 metadata."
---
```

| Kind | Where | Structure |
| --- | --- | --- |
| Guide | `guide/`, and guides at the root | Intro, **Assumed knowledge:** line, one section per task, optional "Caveats", "Next Steps" |
| Concept | `ergo/` | Intro, **Assumed knowledge:** line, explanation, "How This Maps to Fleet SDK" table, "Next Steps" |
| Best practice | `best-practices/` | Intro, **Assumed knowledge:** line, one section per problem, "Next Steps" |
| Recipe | `cookbook/` | **Task:** and **Uses:** lines, "Solution", "How It Works", optional "Caveats", "Next Steps" |
| API reference | `api/` | See [API Pages](#api-pages) |

- **Intro:** one or two sentences that say what the page helps the reader do, before any heading or code.
- **Headings:** Title Case. Name the reader's task or problem ("Sending ERG to Another Address"), not a category
  ("Overview", "Usage") or only the API that solves it ("Using `addTokens()`"). FAQ questions and errors keep sentence case.
- **Recipes:** one complete solution to copy, including validation and error handling. "How It Works" is a numbered list
  that explains decisions, not a line-by-line reading. Add the recipe to `cookbook/index.md` too.
- **Next Steps** `[next-steps]`**:** the last section, with two or three links. Each says what the reader gets:
  `- [Mint a Picture NFT](/cookbook/mint-nft): a one-of-a-kind token with artwork.`
- **Links:** use site paths without an extension, such as `/guide/tokens#minting-a-new-token`, and the target's title or a
  natural phrase as the text. If you rename a heading, search for links to its old anchor.

### Callouts, Tables, and Diagrams

- **Callouts** `[callouts]`**:** at most two per page, never adjacent. Keep them for mistakes that lose funds or leak
  secrets: `danger` for permanent loss, `warning` for wrong results. Work everything else into
  the text, for example by extending an example to show the edge case, or collect it under "Caveats".
- **Caveats:** a bulleted list. Each item opens with the limitation in bold, then says what to do about it.
- **Tables:** for comparing or looking things up. Use a list for steps and a sentence for a single fact.
- **Diagrams:** use the components in `.vitepress/theme/components/` instead of ASCII art. `<TransactionFlow>` shows
  inputs, a transaction, and outputs; its boxes take `title`, `value`, and optional `note` and `tone: "brand" | "muted"`.
  `<PackageLayers />` shows how the packages depend on each other.
- **New diagram components:** color them only with VitePress theme variables (`--vp-c-*`), so they work in light and dark
  mode, and give them a text version in `renderComponent()` in `.vitepress/scripts/llms.ts`.

## Code Examples

- **Introduce every block** with a sentence saying what it does, ending in a colon when the block follows directly.
- **Show one idea per block.** Point to the new line in a longer chain with `// [!code focus]`, and show upgrades with
  `// [!code --]` and `// [!code ++]`.
- **Show results in short trailing comments:** `payment + fee; // 2501100000n`.
- **Write amounts as `bigint`** with separators for large values, and add the readable amount when it isn't obvious:
  `2_500_000_000n // 2.5 ERG`.
- **Use realistic values, and reuse the ones other pages use.** The usual recipient is
  `9gNvAv97W71Wm33GoXgSQBFJxinFubKvE6wh2dEhFTSgYEe783j`, and the usual token is SigUSD,
  `03faf2cb329f2e90d6d23b58d91bbb6c046aa143261cc21f52fbe2824bfcbf04`. Never include a real mnemonic or private key.
- **Pick specific, relatable scenarios:** paying a merchant or minting a coffee shop's loyalty points, not "token A" and
  "address B".
- **Assume the simplest setup.** Don't require a framework, bundler, or back end unless the page is about one.
- **Show the safe path:** set change and a fee, and validate user input in recipes.
- **Show install commands** in a `::: code-group` with npm, pnpm, and yarn tabs.
- **Format by hand** in the SDK's code style (double quotes, semicolons, no trailing commas). The formatter skips Markdown.

### How Examples Are Checked

Every `ts` block is type-checked against the SDK source `[types]`, except signatures on API pages.

- **Provided values:** examples may use the globals in `.vitepress/scripts/prelude.d.ts` without declaring them: `height`,
  `inputs`, `changeAddress`, `ergo`, `ergoConnector`, and `process.env`.
- **Imports** `[imports]`**:** import a name in the first block on the page that uses it. Later blocks may omit it.
- **Blocks that build on each other:** each block is checked on its own. If later blocks use variables from earlier ones,
  add `typecheck: cumulative` to the frontmatter to check the page as one module.
- **Opting out:** put `<!-- no-typecheck -->` before a block to skip it. Use it only for a fragment that continues an
  earlier block, a before/after diff, or code that needs a third-party package. Check that code another way.

## API Pages

Each package has one page; `core` has several. After the title comes a line with the package name and links to related
guides, then sections by kind, such as "Classes", "Functions", and "Types".

- **Coverage** `[api]`**:** every public export needs a heading or a table row starting with its name in backticks.
- **Entry order:** heading, a one-line description, signature, parameters, **Throws**, **Example**, and a "Related:" line. Leave out
  parts that add nothing.
- **Description:** start with a verb: "Adds tokens." Describe behavior; the signature already shows the types.
- **Signatures** `[signatures]`**:** written by hand, so copy them from the source. The checker only confirms that member
  names exist, not that parameters and return types are right.
- **Parameters:** `- **options.sum**: when omitted, ...`. Include defaults, units, and limits.
- **Throws:** name the error class and the condition.
- **Example:** put it right after a line containing only `**Example**`. Without that label, the block is treated as a
  signature and isn't type-checked.
- **Types:** list them in a table whose first column is the type name in backticks.

## Output for AI Assistants

`pnpm docs:build` also publishes `llms.txt`, `llms-full.txt`, and a `.md` version of every page. They're generated, so
edit the source pages. The rules at the top of `llms.txt` come from "Rules for Agents" in `guide/ai-assistants.md`; those
are for projects that *use* Fleet, while this guide is for work on these docs.
