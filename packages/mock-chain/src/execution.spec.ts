import { InsufficientBoxValue, OutputBuilder, TransactionBuilder } from "@fleet-sdk/core";
import type { ErgoHDKey } from "@fleet-sdk/wallet";
import { regularBoxes } from "_test-vectors";
import { describe, expect, it } from "vitest";
import { execute } from "./execution";
import { MockChain, type MockChainOptions } from "./mockChain";
import { mockBlockchainStateContext, mockUTxO } from "./objectMocking";
import { KeyedMockChainParty } from "./party";

describe("Transaction executor", () => {
  const chain = new MockChain();

  it("Should not execute transaction, invalid private key", () => {
    const bob = new KeyedMockChainParty(chain, "bob");
    const unsigned = new TransactionBuilder(1032850)
      .from(regularBoxes)
      .sendChangeTo("9hq9HfNKnK1GYHo8fobgDanuMMDnawB9BPw5tWTga3H91tpnTga")
      .payMinFee()
      .build()
      .toEIP12Object();

    expect(bob.key).not.to.be.undefined;
    const bobKey = bob.key;
    expect(() => execute(unsigned, [bobKey])).not.to.throw();
    expect(execute(unsigned, [bobKey])).to.contain({ success: false });
  });

  it("Should throw if private key is missing", () => {
    const key = new KeyedMockChainParty(chain, "bob").key.wipePrivateData() as ErgoHDKey;
    const unsigned = new TransactionBuilder(1032850)
      .from(regularBoxes)
      .sendChangeTo("9hq9HfNKnK1GYHo8fobgDanuMMDnawB9BPw5tWTga3H91tpnTga")
      .payMinFee()
      .build()
      .toEIP12Object();

    expect(key.isNeutered()).to.be.true;
    expect(() => execute(unsigned, [key])).to.throw();
  });

  it("Should execute transaction", () => {
    const bob = new KeyedMockChainParty(chain, "bob");
    const input = mockUTxO({
      ergoTree: bob.address.ergoTree,
      value: 10000000n,
      assets: [],
      creationHeight: 10328490,
      additionalRegisters: {}
    });

    const unsigned = new TransactionBuilder(1032850)
      .from(input)
      .sendChangeTo("9hq9HfNKnK1GYHo8fobgDanuMMDnawB9BPw5tWTga3H91tpnTga")
      .payMinFee()
      .build()
      .toEIP12Object();

    expect(bob.key).not.to.be.undefined;
    const bobKey = bob.key as ErgoHDKey;
    expect(execute(unsigned, [bobKey])).to.contain({ success: true });
  });

  // sigmastate calculates header ids by itself and rejects contexts with broken chains
  it.each([1, 2, 3, 4])("Should execute with mocked headers of version %i", (version) => {
    const bob = new KeyedMockChainParty(chain, "bob");
    const unsigned = new TransactionBuilder(1032850)
      .from(mockUTxO({ ergoTree: bob.address.ergoTree, value: 10000000n }))
      .sendChangeTo(bob.address)
      .payMinFee()
      .build()
      .toEIP12Object();

    const context = mockBlockchainStateContext({
      headers: { quantity: 10, version, fromHeight: 1032850 }
    });

    expect(execute(unsigned, [bob.key as ErgoHDKey], { context })).to.be.deep.equal({
      success: true
    });
  });

  describe("Minimum box value", () => {
    const setup = (parameters?: MockChainOptions["parameters"]) => {
      const chain = new MockChain({ height: 1032850, parameters });
      const bob = chain.newParty("bob").addBalance({ nanoergs: 10000000n });
      const unsigned = new TransactionBuilder(chain.height)
        .from(bob.utxos)
        .to(new OutputBuilder(2n, bob.address))
        .sendChangeTo(bob.address)
        .payMinFee()
        .configure((settings) => settings.allowDustOutputs())
        .build();

      return { chain, bob, unsigned };
    };

    it("Should reject outputs below the minimum value", () => {
      const { chain, bob, unsigned } = setup();

      expect(() => chain.execute(unsigned)).toThrow(InsufficientBoxValue);
      expect(chain.execute(unsigned, { throw: false })).toBe(false);
      expect(bob.balance.nanoergs).toBe(10000000n);
      expect(chain.height).toBe(1032850);
    });

    it("Should reject outputs below the minimum value of EIP-12 transactions", () => {
      const { bob, unsigned } = setup();
      const result = execute(unsigned.toEIP12Object(), [bob.key]);

      expect(result).toMatchObject({ success: false, reason: { index: 0, value: 2n } });
    });

    it("Should follow the minValuePerByte blockchain parameter", () => {
      const { chain, unsigned } = setup({ minValuePerByte: 0 });

      expect(chain.execute(unsigned)).toBe(true);
    });
  });
});
