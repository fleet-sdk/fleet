---
description: "Why amounts are integers in the smallest unit, and how to convert to and from decimals for display."
---

# Amounts and Decimals

Every amount on Ergo, whether ERG in a box or a token balance, is a whole number of the smallest unit. This page explains why, where decimals come from, and where your application should convert between the two.

**Assumed knowledge:** [Boxes, Registers, and Tokens](/ergo/boxes).

## Amounts Are Counted in the Smallest Unit

The blockchain never stores "1.5 ERG". It stores `1500000000`, a count of **nanoERG**, the smallest unit of ERG:

1 ERG = 1,000,000,000 nanoERG (10<sup>9</sup>)

Tokens work the same way. A token amount is a count of the token's smallest unit, called its **base unit**. There is no fractional part anywhere on-chain.

| What a person sees | What the blockchain stores |
| --- | --- |
| 1 ERG | `1000000000` nanoERG |
| 0.0011 ERG (the usual fee) | `1100000` nanoERG |
| 1.50 of a token with 2 decimals | `150` base units |
| 1 NFT (0 decimals) | `1` base unit |

## Why Amounts Are Integers

**Every node must reach exactly the same result.** When a node validates a transaction, it checks that the ERG in the outputs equals the ERG in the inputs, and that no token amount grows. If those sums were computed with floating-point numbers, rounding could differ between implementations, or let tiny amounts appear or disappear. Integer arithmetic is exact and gives the same answer on every machine.

**Contracts compare amounts exactly.** In ErgoScript, box values and token amounts are `Long` values, 64-bit signed integers. A condition such as `OUTPUTS(0).value >= 10000000000L` (at least 10 ERG) must mean the same thing to every node, down to the last nanoERG.

## Decimals Are Display Metadata

If amounts are integers, where do "2.5 ERG" and "1.50 SigUSD" come from? From a convention about where to put the decimal point when *displaying* the number:

- ERG has 9 decimals by convention.
- A token's decimals are written in register `R6` of the box that minted it, following [EIP-4](https://github.com/ergoplatform/eips/blob/master/eip-0004.md). The protocol never reads them; wallets and explorers do.

The same stored amount `150` displays as `150` for a token with 0 decimals and as `1.50` for one with 2 decimals. A token minted without metadata has no decimals, so show its base units as they are.

## Handling Amounts in JavaScript

A JavaScript `number` is a 64-bit floating-point value. It represents integers exactly only up to 2<sup>53</sup> − 1, while Ergo amounts go up to 2<sup>63</sup> − 1, and its fractional arithmetic rounds:

```ts
0.1 + 0.2; // 0.30000000000000004
Number(9_007_199_254_740_993n); // 9007199254740992, off by one
```

Use `bigint` instead. Its arithmetic is exact at any size:

```ts
const payment = 2_500_000_000n; // 2.5 ERG in nanoERG
const fee = 1_100_000n; // 0.0011 ERG
const total = payment + fee; // 2501100000n, exact
```

Fleet accepts amounts as a `bigint` or a numeric string, and returns `bigint`.

## Converting at the Edges

Keep amounts in base units everywhere inside your application: in state, API payloads, databases, and comparisons. Convert only at the edges, when you show an amount to a person or read one they typed.

Converting means moving the decimal point by the asset's number of decimals. Use a decimal library for this, such as [`bignumber.js`](https://github.com/MikeMcl/bignumber.js):

<!-- no-typecheck -->
```ts
import BigNumber from "bignumber.js";

/** Base units to text, for display. */
function formatAmount(amount: bigint, decimals: number): string {
  return new BigNumber(amount.toString()).shiftedBy(-decimals).toFormat();
}

/** Text to base units, from user input. */
function parseAmount(text: string, decimals: number): bigint {
  const amount = new BigNumber(text).shiftedBy(decimals);
  if (!amount.isInteger() || amount.isNegative()) throw new Error("Enter a valid amount.");

  return BigInt(amount.toFixed());
}

formatAmount(1_500_000_000n, 9); // "1.5"
parseAmount("1.5", 9); // 1500000000n
```

::: warning Never use `parseFloat()` for amounts
For a token with 2 decimals, `parseFloat("2.3") * 100` is `229.99999999999997`, and truncating it gives 229 base units instead of 230. Parse text straight into a `bigint`.
:::

## How This Maps to Fleet SDK

| Ergo concept | In Fleet |
| --- | --- |
| ERG amount | `bigint` nanoERG: `OutputBuilder` values, `box.value`, `payFee()` |
| Token amount | `bigint` base units: `addTokens()`, `mintToken()`, `burnTokens()` |
| Token decimals | `mintToken({ decimals })` writes them to `R6` |
| Common amounts | `RECOMMENDED_MIN_FEE_VALUE` and `SAFE_MIN_BOX_VALUE`, in nanoERG |

## Next Steps

- [Transactions and Fees](/ergo/transactions): how boxes are spent and created.
- [Sending and Minting Tokens](/guide/tokens): put token amounts into practice.
