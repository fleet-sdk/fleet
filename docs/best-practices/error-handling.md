---
description: "The errors Fleet throws, how to tell them apart, and what to tell the user."
---

# Handling Errors

Transactions fail for ordinary reasons: the user doesn't have enough funds, declines to sign, or someone else spends a box first. This page lists the errors Fleet throws, how to tell them apart, and what to tell the user.

**Assumed knowledge:** [Building Transactions](/transaction-building).

## Telling Errors Apart

Identify Fleet errors with `instanceof`, not by `name` or `message`. Minifiers can change class names, and messages may change between versions:

```ts
import { InsufficientInputs, NotAllowedTokenBurning, OutputBuilder, TransactionBuilder } from "@fleet-sdk/core";

try {
  new TransactionBuilder(height)
    .from(inputs)
    .to(new OutputBuilder(5_000_000_000n, "9gNvAv97W71Wm33GoXgSQBFJxinFubKvE6wh2dEhFTSgYEe783j"))
    .sendChangeTo(changeAddress)
    .payMinFee()
    .build();
} catch (error) {
  if (error instanceof InsufficientInputs) {
    console.log("Not enough funds:", error.unreached);
  } else if (error instanceof NotAllowedTokenBurning) {
    console.log("This transaction would destroy tokens");
  } else {
    throw error; // a bug, not a user problem
  }
}
```

The error classes in `@fleet-sdk/core` extend `FleetError` from `@fleet-sdk/common`, so `error instanceof FleetError` matches any of them. Their `name` is the class name, which is useful in logs.

## Errors from Building a Transaction

| Error | Cause | What to tell the user |
| --- | --- | --- |
| `InsufficientInputs` | The inputs can't cover the outputs, fee, burns, and the minimum value of the change boxes. `unreached` holds the missing `nanoErgs` and `tokens`. | "You need X more ERG" or "You need X more of token Y". |
| `InsufficientBoxValue` | An output holds less than the minimum value for its size. `index`, `value`, and `minValue` describe it. | "The amount is too small. Send at least X ERG." |
| `NotAllowedTokenBurning` | Tokens would be destroyed without `burnTokens()` or permission. | Usually a bug: a missing `sendChangeTo()`, or outputs built by hand. |
| `MalformedTransaction` | ERG would be burned (often a missing `sendChangeTo()`), more than one token is being minted, or there are no inputs or outputs. | A bug in your code. |
| `NonStandardizedMinting` | A token minted in the transaction appears in more than one output. | A bug in your code. |
| `InvalidInput` | An input's `boxId` doesn't match its contents. | The box data is corrupted or forged; fetch it again. |
| `DuplicateInputError` | The same box was added twice. | A bug in your code. |
| `DuplicateInputSelectionError` | A custom selection strategy returned the same box twice. | A bug in the strategy. |
| `InvalidRegistersPacking` | A register is set with a gap below it, such as `R6` without `R5`. | A bug in your code. |
| `MaxTokensOverflow` | An output has more than 100 distinct tokens. | Split the tokens across outputs. |
| `UndefinedCreationHeight` | An output was built without a creation height. | A bug in your code. |
| `InvalidAddress` | An address failed validation. | "Check the address and try again." |

## Turning a Shortfall into a Message

`unreached` holds the missing amounts in base units: nanoERG for ERG, and base units for each token:

```ts
function describeShortfall(error: InsufficientInputs): string {
  const parts: string[] = [];
  if (error.unreached.nanoErgs) parts.push(`${error.unreached.nanoErgs} nanoERG`);
  for (const token of error.unreached.tokens ?? []) parts.push(`${token.amount} of ${token.tokenId}`);
  return `You need ${parts.join(" and ")} more to make this transaction.`;
}
```

## Errors from Wallets and Providers

Browser wallets reject `sign_tx()` when the user declines, and `submit_tx()` when the node refuses the transaction. Their error shapes vary between wallets, so treat any rejection from `sign_tx()` as "not signed" and show a neutral message.

`submitTransaction()` and `checkTransaction()` of the [blockchain providers](/api/blockchain-providers) don't throw for rejected transactions; they resolve with `{ success: false, message }`. Network failures and errors of the server from other methods throw `BlockchainProviderError` or a fetch error. Retry those, not rejected transactions.

## Double Spends

If someone else spends a box between building and submitting, the node rejects the transaction. This is common with shared contract boxes and with concurrent back-end jobs. Fetch boxes immediately before building, rebuild and ask for a new signature on rejection, and run back-end jobs that share a wallet one at a time.

## Next Steps

- [Testing](/best-practices/testing): catch these errors before users do.
- [Errors reference](/api/core/errors).
