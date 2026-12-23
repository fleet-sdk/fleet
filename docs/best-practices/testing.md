---
description: "Test transaction logic and contracts automatically, without touching the blockchain."
---

# Testing

Transaction code is hard to test by hand: every manual test costs fees, needs funded wallets, and can't easily reproduce a failure. This page shows how to test transaction logic and contracts automatically, without touching the blockchain.

**Assumed knowledge:** [Testing Contracts](/guide/testing-contracts).

## Testing Transaction Shapes

Much transaction logic doesn't involve contracts at all: which outputs exist, how much each receives, where the change goes. Test it by building the transaction from mock boxes and asserting on the result. `mockUTxO()` creates a box with a valid ID, so the builder accepts it:

```ts
import { OutputBuilder, TransactionBuilder } from "@fleet-sdk/core";
import { mockUTxO } from "@fleet-sdk/mock-chain";
import { expect, it } from "vitest";

const MERCHANT = "9gNvAv97W71Wm33GoXgSQBFJxinFubKvE6wh2dEhFTSgYEe783j";
const CUSTOMER_TREE = "0008cd03fe069cc37c9496306720b313919db2a5de88f6bb83d82fd60522b263e9eb4d06";

it("pays the merchant and returns change to the customer", () => {
  const wallet = [mockUTxO({ ergoTree: CUSTOMER_TREE, value: 3_000_000_000n })];

  const transaction = new TransactionBuilder(1_000)
    .from(wallet)
    .to(new OutputBuilder(2_500_000_000n, MERCHANT))
    .sendChangeTo(CUSTOMER_TREE)
    .payMinFee()
    .build();

  expect(transaction.outputs[0].value).toBe(2_500_000_000n);
  expect(transaction.change).toHaveLength(1);
  expect(transaction.change[0].value).toBe(3_000_000_000n - 2_500_000_000n - 1_100_000n);
});
```

These tests are fast and need no network. Use a fixed height so results don't change over time.

## Testing Contracts

When a contract is involved, assert that the network would *accept* the transaction, not only that it builds. Run it on a [`MockChain`](/guide/testing-contracts), which evaluates contracts with the reference interpreter.

For each contract, test:

- **The happy path**, where the intended party spends under the intended conditions.
- **Each condition on its own.** For "after the deadline, by the beneficiary", test before the deadline with the right key, and after it with the wrong key.
- **Who can sign.** Pass `signers` explicitly. Without it, every party's key is available, and a test can pass because the wrong person signed.
- **State carried forward.** If the contract recreates itself, check the new box's registers and value, not only that `execute()` succeeded.

[Test a Time-Locked Contract](/cookbook/time-locked-contract) applies all four.

## Keeping Tests Independent

Share one `MockChain` per test file and reset it in `beforeEach`, rather than letting tests depend on each other's leftover boxes. `reset()` restores the starting height and empties every party; funding each test explicitly makes its preconditions visible.

## Testing Against Real Data

Some bugs only appear with real boxes: unexpected registers, many tokens, or values near the minimum. Save a few real boxes from a [provider](/guide/blockchain-providers) as JSON fixtures and use them in shape tests. Fixtures keep tests deterministic, unlike live queries.

## Next Steps

- [Migration & Changelog](/migration): keep up with API changes.
- [`@fleet-sdk/mock-chain` reference](/api/mock-chain).
