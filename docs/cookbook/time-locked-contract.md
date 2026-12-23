---
description: "Write a time-locked contract and test it on a mock chain."
---

# Test a Time-Locked Contract

**Task:** write a contract that holds a gift for a beneficiary until a deadline, and prove with automated tests that the beneficiary can claim it after the deadline, but not before, and that nobody else can claim it at all.

**Uses:** [Compiling Contracts](/guide/compiling-contracts), [Testing Contracts](/guide/testing-contracts).

## Solution

```ts [timeLock.spec.ts]
import { compile } from "@fleet-sdk/compiler";
import { OutputBuilder, TransactionBuilder } from "@fleet-sdk/core";
import { MockChain } from "@fleet-sdk/mock-chain";
import { SGroupElement, SInt, SSigmaProp } from "@fleet-sdk/serializer";
import { beforeEach, describe, expect, it } from "vitest";

const TIME_LOCK = `{
  sigmaProp(HEIGHT > deadline) && beneficiary
}`;

describe("time-locked gift", () => {
  const chain = new MockChain({ height: 1_000 });
  const giver = chain.newParty("Giver");
  const beneficiary = chain.newParty("Beneficiary");
  const stranger = chain.newParty("Stranger");

  const contract = compile(TIME_LOCK, {
    map: {
      deadline: SInt(1_100),
      beneficiary: SSigmaProp(SGroupElement(beneficiary.key.publicKey))
    }
  });
  const vault = chain.newParty({ name: "Vault", ergoTree: contract.toHex() });

  const GIFT = 5_000_000_000n;

  beforeEach(() => {
    chain.reset();
    giver.addBalance({ nanoergs: 10_000_000_000n });

    const lock = new TransactionBuilder(chain.height)
      .from(giver.utxos)
      .to(new OutputBuilder(GIFT, contract))
      .sendChangeTo(giver.address)
      .payMinFee()
      .build();

    chain.execute(lock, { signers: [giver] });
  });

  function claimTo(recipient: typeof beneficiary) {
    return new TransactionBuilder(chain.height)
      .from(vault.utxos)
      .to(new OutputBuilder(GIFT - 1_100_000n, recipient.address))
      .payMinFee()
      .build();
  }

  it("locks the gift in the vault", () => {
    expect(vault.balance.nanoergs).toBe(GIFT);
  });

  it("rejects a claim before the deadline", () => {
    expect(chain.execute(claimTo(beneficiary), { signers: [beneficiary], throw: false })).toBe(false);
    expect(vault.balance.nanoergs).toBe(GIFT);
  });

  it("lets the beneficiary claim after the deadline", () => {
    chain.jumpTo(1_101);

    expect(chain.execute(claimTo(beneficiary), { signers: [beneficiary] })).toBe(true);
    expect(beneficiary.balance.nanoergs).toBe(GIFT - 1_100_000n);
    expect(vault.balance.nanoergs).toBe(0n);
  });

  it("never lets anyone else claim", () => {
    chain.jumpTo(2_000);

    expect(chain.execute(claimTo(stranger), { signers: [stranger], throw: false })).toBe(false);
  });
});
```

Run it with `npx vitest timeLock.spec.ts`.

## How It Works

1. **The contract is compiled once, with values injected by name.** The deadline is an `Int`; the beneficiary's public key becomes a `SigmaProp`, which is satisfied only by a signature from that key.
2. **`beforeEach` starts every test from the same state.** `reset()` clears all boxes and restores the starting height, then the giver locks the gift again.
3. **Each claim is built at the current height.** `claimTo()` is a function so it reads `chain.height` when called, after `jumpTo()` has moved the chain.
4. **`signers` controls who signs.** Restricting signers to the stranger proves that the stranger's key alone can't satisfy the contract, even after the deadline.
5. **Negative tests use `throw: false`.** `execute()` returns `false` instead of throwing, and balances are unchanged.

## Next Steps

- [Testing](/best-practices/testing): structure larger contract test suites.
- [Spending from Contracts](/guide/contract-interaction): build the claim transaction in a real dApp.
