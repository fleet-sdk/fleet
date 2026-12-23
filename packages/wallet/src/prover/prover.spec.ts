import {
  ErgoMessage,
  ErgoUnsignedInput,
  ErgoUnsignedTransaction,
  Network,
  OutputBuilder,
  SGroupElement,
  SSigmaProp,
  TransactionBuilder
} from "@fleet-sdk/core";
import { hex } from "@fleet-sdk/crypto";
import { Address, Transaction, verify_signature } from "ergo-lib-wasm-nodejs";
import * as otherCore from "packages/core/src";
import { describe, expect, it } from "vitest";
import { mockUTxO } from "../../../mock-chain/src"; // let's avoid circular dependencies
import { ErgoHDKey } from "../ergoHDKey";
import { generateMnemonic } from "../mnemonic";
import { type KeyMap, Prover } from "./prover";

const height = 1234209;
const externalAddress = "9gN8gmyaDBuWPZLn8zj9uZxnLUj4TE9rtedtLGNjf6cUhTmoTwc";

const toBytes = (input: string | undefined | null) => hex.decode(input ?? "");

describe("Transaction signing", () => {
  it("Should sign a transaction with a single secret and a single input", async () => {
    // generate keys
    const rootKey = await ErgoHDKey.fromMnemonic(generateMnemonic());

    // mock inputs
    const input = mockUTxO({
      value: 1_000_000_000n,
      ergoTree: rootKey.address.ergoTree
    });

    // build the unsigned transaction
    const unsignedTx = new TransactionBuilder(height)
      .from(input)
      .to(new OutputBuilder(10_000_000n, externalAddress))
      .sendChangeTo(rootKey.address)
      .payMinFee()
      .build();

    // sign
    const prover = new Prover();
    const signedTx = prover.signTransaction(unsignedTx, [rootKey]);

    // verify
    const proof = toBytes(signedTx.inputs[0].spendingProof?.proofBytes);

    // verify using own verifier
    expect(prover.verify(unsignedTx, proof, rootKey)).to.be.true;

    // verify using sigma-rust for comparison
    const txBytes = unsignedTx.toBytes();
    const addr = Address.from_public_key(rootKey.publicKey);
    expect(verify_signature(addr, txBytes, proof)).to.be.true;
  });

  it("Should sign a transaction with a single secret and a single input and data input", async () => {
    // generate keys
    const rootKey = await ErgoHDKey.fromMnemonic(generateMnemonic());

    // mock inputs
    const input = mockUTxO({
      value: 1_000_000_000n,
      ergoTree: rootKey.address.ergoTree
    });

    // build the unsigned transaction
    const unsignedTx = new TransactionBuilder(height)
      .from(input)
      .to(new OutputBuilder(10_000_000n, externalAddress))
      .withDataFrom(mockUTxO({ ergoTree: rootKey.address.ergoTree }))
      .sendChangeTo(rootKey.address)
      .payMinFee()
      .build();

    // sign
    const prover = new Prover();
    const signedTx = prover.signTransaction(unsignedTx, [rootKey]);

    // verify
    const proof = toBytes(signedTx.inputs[0].spendingProof?.proofBytes);

    // verify using own verifier
    expect(prover.verify(unsignedTx, proof, rootKey)).to.be.true;

    // verify using sigma-rust for comparison
    const txBytes = unsignedTx.toBytes();
    const addr = Address.from_public_key(rootKey.publicKey);
    expect(verify_signature(addr, txBytes, proof)).to.be.true;
  });

  it("Should require explicit assignment for a register-based script", async () => {
    // generate keys
    const rootKey = await ErgoHDKey.fromMnemonic(generateMnemonic());
    const child1 = rootKey.deriveChild(1);

    // mock inputs
    const input = mockUTxO({
      value: 1_000_000_000n,
      ergoTree: "190600e4c6a70408" /** SELF.R4[SigmaProp].get */,
      additionalRegisters: {
        R4: SSigmaProp(SGroupElement(child1.publicKey)).toHex()
      }
    });

    // build the unsigned transaction
    const unsignedTx = new TransactionBuilder(height)
      .from(input)
      .to(new OutputBuilder(10_000_000n, externalAddress))
      .sendChangeTo(rootKey.address)
      .payMinFee()
      .build();

    // sign
    const prover = new Prover();
    expect(() => prover.signTransaction(unsignedTx, [rootKey, child1])).to.throw();
    const signedTx = prover.signTransaction(unsignedTx, { 0: child1 });

    // verify
    const proof = toBytes(signedTx.inputs[0].spendingProof?.proofBytes);

    // verify using own verifier
    expect(prover.verify(unsignedTx, proof, child1)).to.be.true;

    // verify using sigma-rust for comparison
    const txBytes = unsignedTx.toBytes();
    const addr = Address.from_public_key(child1.publicKey);
    expect(verify_signature(addr, txBytes, proof)).to.be.true;
  });

  it("Should select corresponding key and sign a transaction with multiple secrets and a single input", async () => {
    // generate keys
    const rootKey = await ErgoHDKey.fromMnemonic(generateMnemonic());
    const child1 = rootKey.deriveChild(1);
    const child2 = rootKey.deriveChild(2);

    // mock inputs
    const input = mockUTxO({
      value: 1_000_000_000n,
      ergoTree: rootKey.address.ergoTree
    });

    // build the unsigned transaction
    const unsignedTx = new TransactionBuilder(height)
      .from(input)
      .to(new OutputBuilder(10_000_000n, externalAddress))
      .sendChangeTo(rootKey.address)
      .payMinFee()
      .build();

    // sign
    const prover = new Prover();
    const signedTx = prover.signTransaction(unsignedTx.toEIP12Object(), [rootKey, child1, child2]);

    // verify
    const proof = toBytes(signedTx.inputs[0].spendingProof?.proofBytes);

    // verify using own verifier
    expect(prover.verify(unsignedTx, proof, rootKey)).to.be.true;

    // verify using sigma-rust for comparison
    const txBytes = unsignedTx.toBytes();
    const addr = Address.from_public_key(rootKey.publicKey);
    expect(verify_signature(addr, txBytes, proof)).to.be.true;
  });

  it("Should select corresponding key and sign a transaction with multiple secrets and multiple inputs", async () => {
    // generate keys
    const rootKey = await ErgoHDKey.fromMnemonic(generateMnemonic());
    const child1 = rootKey.deriveChild(1);
    const child2 = rootKey.deriveChild(2);

    // mock inputs
    const inputs = [
      mockUTxO({ value: 1_000_000_000n, ergoTree: rootKey.address.ergoTree }),
      mockUTxO({ value: 1_000_000_000n, ergoTree: child2.address.ergoTree })
    ];

    // build the unsigned transaction
    const unsignedTx = new TransactionBuilder(height)
      .from(inputs)
      .to(new OutputBuilder(10_000_000n, externalAddress))
      .configureSelector((selector) => selector.ensureInclusion("all")) // ensure the inclusion of all inputs
      .sendChangeTo(rootKey.address)
      .payMinFee()
      .build();

    // sign
    const prover = new Prover();
    const signedTx = prover.signTransaction(unsignedTx.toEIP12Object(), [rootKey, child1, child2]);

    // verify
    const txBytes = unsignedTx.toBytes();
    const proof0 = toBytes(signedTx.inputs[0].spendingProof?.proofBytes);
    const proof1 = toBytes(signedTx.inputs[1].spendingProof?.proofBytes);

    // verify using own verifier
    expect(prover.verify(txBytes, proof0, rootKey)).to.be.true;
    expect(prover.verify(txBytes, proof1, child2)).to.be.true;

    // verify using sigma-rust for comparison
    const addr1 = Address.from_public_key(rootKey.publicKey);
    expect(verify_signature(addr1, txBytes, proof0)).to.be.true;
    const addr2 = Address.from_public_key(child2.publicKey);
    expect(verify_signature(addr2, txBytes, proof1)).to.be.true;
  });

  it("Should use mapper to force input signing by a selected secret and fallback to _", async () => {
    // generate keys
    const rootKey = await ErgoHDKey.fromMnemonic(generateMnemonic());
    const child1 = rootKey.deriveChild(1);
    const child2 = rootKey.deriveChild(2);
    const child3 = rootKey.deriveChild(3);

    // mock inputs
    const inputs = [
      mockUTxO({ value: 1_000_000_000n, ergoTree: rootKey.address.ergoTree }),
      mockUTxO({ value: 1_000_000_000n, ergoTree: child2.address.ergoTree }),
      mockUTxO({ value: 1_000_000_000n, ergoTree: child1.address.ergoTree })
    ];

    // build the unsigned transaction
    const unsignedTx = new TransactionBuilder(height)
      .from(inputs)
      .to(new OutputBuilder(10_000_000n, externalAddress))
      .configureSelector((selector) => selector.ensureInclusion("all")) // ensure the inclusion of all inputs
      .sendChangeTo(rootKey.address)
      .payMinFee()
      .build();

    // sign
    const prover = new Prover();
    const signedTx = prover.signTransaction(unsignedTx.toEIP12Object(), {
      0: child2, // input 0 will be signed by child2,
      1: rootKey, // input 1 will be signed by rootKey,
      _: [child1, child3] // every other input will be signed by child1 and child3 as necessary
    });

    // verify
    const txBytes = unsignedTx.toBytes();
    const proof0 = toBytes(signedTx.inputs[0].spendingProof?.proofBytes);
    const proof1 = toBytes(signedTx.inputs[1].spendingProof?.proofBytes);
    const proof2 = toBytes(signedTx.inputs[2].spendingProof?.proofBytes);

    expect(prover.verify(txBytes, proof0, rootKey)).to.be.false; // inverted by the mapper
    expect(prover.verify(txBytes, proof0, child2)).to.be.true; // inverted by the mapper

    expect(prover.verify(txBytes, proof1, child2)).to.be.false; // inverted by the mapper
    expect(prover.verify(txBytes, proof1, rootKey)).to.be.true; // inverted by the mapper

    expect(prover.verify(txBytes, proof2, child1)).to.be.true; // not inverted by the mapper
  });

  it("Should use mapper to force input signing by a selected secret, no fallback", async () => {
    // generate keys
    const rootKey = await ErgoHDKey.fromMnemonic(generateMnemonic());
    const child1 = rootKey.deriveChild(1);

    // mock inputs
    const inputs = [
      mockUTxO({ value: 1_000_000_000n, ergoTree: rootKey.address.ergoTree }),
      mockUTxO({ value: 1_000_000_000n, ergoTree: child1.address.ergoTree })
    ];

    // build the unsigned transaction
    const unsignedTx = new TransactionBuilder(height)
      .from(inputs)
      .to(new OutputBuilder(10_000_000n, externalAddress))
      .configureSelector((selector) => selector.ensureInclusion("all")) // ensure the inclusion of all inputs
      .sendChangeTo(rootKey.address)
      .payMinFee()
      .build();

    // sign
    const prover = new Prover();
    const signedTx = prover.signTransaction(unsignedTx.toEIP12Object(), {
      0: child1, // input 0 will be signed by child2,
      1: rootKey // input 1 will be signed by rootKey,
    });

    // verify
    const txBytes = unsignedTx.toBytes();
    const proof0 = toBytes(signedTx.inputs[0].spendingProof?.proofBytes);
    const proof1 = toBytes(signedTx.inputs[1].spendingProof?.proofBytes);

    expect(prover.verify(txBytes, proof0, rootKey)).to.be.false; // inverted by the mapper
    expect(prover.verify(txBytes, proof0, child1)).to.be.true; // inverted by the mapper

    expect(prover.verify(txBytes, proof1, child1)).to.be.false; // inverted by the mapper
    expect(prover.verify(txBytes, proof1, rootKey)).to.be.true; // inverted by the mapper
  });

  it("Should leave inputs mapped to null without a proof", () => {
    const key = ErgoHDKey.fromMnemonicSync(generateMnemonic());
    const unsignedTx = new TransactionBuilder(height)
      .from([
        mockUTxO({ value: 1_000_000_000n, ergoTree: "10010101d17300" /** sigmaProp(true) */ }),
        mockUTxO({ value: 1_000_000_000n, ergoTree: key.address.ergoTree })
      ])
      .to(new OutputBuilder(10_000_000n, externalAddress))
      .configureSelector((selector) => selector.ensureInclusion("all"))
      .sendChangeTo(key.address)
      .payMinFee()
      .build();
    unsignedTx.inputs[0].setContextExtension({ 0: "0402" });

    const prover = new Prover();
    const signedTx = prover.signTransaction(unsignedTx, { 0: null, _: [key] });

    const [input0, input1] = signedTx.inputs;
    expect(input0.spendingProof).to.be.deep.equal({
      extension: unsignedTx.inputs[0].extension,
      proofBytes: ""
    });
    expect(prover.verify(unsignedTx, toBytes(input1.spendingProof?.proofBytes), key)).to.be.true;

    // signed transaction must be parseable by sigma-rust and keep the same id
    expect(Transaction.from_json(JSON.stringify(signedTx)).id().to_str()).to.be.equal(
      unsignedTx.id
    );

    // null takes precedence over the automatic lookup
    const unproven = prover.signTransaction(unsignedTx, { 0: null, 1: null, _: [key] });
    expect(unproven.inputs[1].spendingProof?.proofBytes).to.be.equal("");

    // missing entries must not be handled as null
    const error = "Unable to find the corresponding secret for the input 0:";
    expect(() => prover.signTransaction(unsignedTx, { _: [key] })).to.throw(error);
    expect(() =>
      prover.signTransaction(unsignedTx, { 0: undefined, _: [key] } as unknown as KeyMap)
    ).to.throw(error);
  });

  it("Should throw if no corresponding key is found", async () => {
    // generate keys
    const rootKey = await ErgoHDKey.fromMnemonic(generateMnemonic());
    const child1 = rootKey.deriveChild(1);
    const child2 = rootKey.deriveChild(2);

    // mock inputs
    const input = mockUTxO({
      value: 1_000_000_000n,
      ergoTree: rootKey.address.ergoTree
    });

    // build the unsigned transaction
    const unsignedTx = new TransactionBuilder(height)
      .from(input)
      .to(new OutputBuilder(10_000_000n, externalAddress))
      .sendChangeTo(rootKey.address)
      .payMinFee()
      .build();

    const prover = new Prover();
    expect(() => prover.signTransaction(unsignedTx, [child1, child2])).to.throw(
      "Unable to find the corresponding secret for the input 0:"
    );
    expect(() => prover.signTransaction(unsignedTx, [child1])).to.throw(
      "Unable to find the corresponding secret for the input 0:"
    );
  });

  it("Should match uppercase P2PK ErgoTree hex via automatic lookup", async () => {
    const rootKey = await ErgoHDKey.fromMnemonic(generateMnemonic());
    const input = mockUTxO({
      value: 1_000_000_000n,
      ergoTree: rootKey.address.ergoTree.toUpperCase()
    });
    const unsignedTx = new TransactionBuilder(height)
      .from(input)
      .to(new OutputBuilder(10_000_000n, externalAddress))
      .sendChangeTo(rootKey.address)
      .payMinFee()
      .build();

    const prover = new Prover();
    const signedTx = prover.signTransaction(unsignedTx, [rootKey]);
    const proof = toBytes(signedTx.inputs[0].spendingProof?.proofBytes);
    expect(prover.verify(unsignedTx, proof, rootKey)).to.be.true;
  });

  it("Should sign a transaction with a single secret and a multiple inputs", async () => {
    // generate keys
    const rootKey = await ErgoHDKey.fromMnemonic(generateMnemonic());

    // mock inputs
    const inputs = Array.from({ length: 10 }).map((_, index) =>
      mockUTxO({
        value: 1_000_000_000n * BigInt(index + 1),
        ergoTree: rootKey.address.ergoTree
      })
    );

    // build the unsigned transaction
    const unsignedTx = new TransactionBuilder(height)
      .from(inputs)
      .to(new OutputBuilder(10_000_000n, externalAddress))
      .configureSelector((selector) => selector.ensureInclusion("all")) // ensure the inclusion of all inputs
      .sendChangeTo(rootKey.address)
      .payMinFee()
      .build();

    // verify if all inputs are included
    expect(unsignedTx.inputs.length).to.be.equal(10);

    // sign
    const prover = new Prover();
    const signedTx = prover.signTransaction(unsignedTx, [rootKey]);

    // verify
    const txBytes = unsignedTx.toBytes();

    // verify all inputs using own verifier
    for (const input of signedTx.inputs) {
      const proof = toBytes(input.spendingProof?.proofBytes);
      expect(prover.verify(txBytes, proof, rootKey)).to.be.true;
    }

    // verify all inputs using sigma-rust for comparison
    const addr = Address.from_public_key(rootKey.publicKey);
    for (const input of signedTx.inputs) {
      const proof = toBytes(input.spendingProof?.proofBytes);
      expect(verify_signature(addr, txBytes, proof)).to.be.true;
    }
  });

  it("Should throw when trying to sign without a secret key", async () => {
    const key = await ErgoHDKey.fromMnemonic(generateMnemonic());
    const neuteredKey = key.wipePrivateData();

    // mock inputs
    const input = mockUTxO({
      value: 1_000_000_000n,
      ergoTree: neuteredKey.address.ergoTree
    });

    // build the unsigned transaction
    const unsignedTx = new TransactionBuilder(height)
      .from(input)
      .to(new OutputBuilder(10_000_000n, externalAddress))
      .sendChangeTo(neuteredKey.address)
      .payMinFee()
      .build();

    // sign
    const prover = new Prover();
    expect(() =>
      prover.signTransaction(unsignedTx.toEIP12Object(), [neuteredKey as ErgoHDKey])
    ).to.throw("Private key is not present");
  });
});

describe("Individual input signing", () => {
  const alice = ErgoHDKey.fromMnemonicSync(generateMnemonic());
  const bob = ErgoHDKey.fromMnemonicSync(generateMnemonic());

  const unsignedTx = new TransactionBuilder(height)
    .from([
      mockUTxO({ value: 1_000_000_000n, ergoTree: alice.address.ergoTree }),
      mockUTxO({ value: 1_000_000_000n, ergoTree: bob.address.ergoTree })
    ])
    .to(new OutputBuilder(10_000_000n, externalAddress))
    .configureSelector((selector) => selector.ensureInclusion("all"))
    .sendChangeTo(alice.address)
    .payMinFee()
    .build();
  unsignedTx.inputs[1].setContextExtension({ 0: "0402" });

  it("Should sign each input separately", () => {
    const prover = new Prover();
    const txBytes = unsignedTx.toBytes();
    const eip12Tx = unsignedTx.toEIP12Object();

    for (const [index, key] of [alice, bob].entries()) {
      for (const tx of [unsignedTx, eip12Tx]) {
        const signed = prover.signInput(tx, index, key);
        const proof = toBytes(signed.spendingProof?.proofBytes);

        expect(signed.boxId).to.be.equal(eip12Tx.inputs[index].boxId);
        expect(signed.spendingProof?.extension).to.be.deep.equal(eip12Tx.inputs[index].extension);
        expect(prover.verify(unsignedTx, proof, key)).to.be.true;

        // verify using sigma-rust for comparison
        const addr = Address.from_public_key(key.publicKey);
        expect(verify_signature(addr, txBytes, proof)).to.be.true;
      }
    }
  });

  it("Should throw if the input doesn't exist", () => {
    const prover = new Prover();

    for (const index of [-1, 2]) {
      expect(() => prover.signInput(unsignedTx, index, alice)).to.throw(
        `Input ${index} not found in the transaction`
      );
    }
  });

  it("Should throw when trying to sign without a secret key", () => {
    const neuteredKey = ErgoHDKey.fromMnemonicSync(generateMnemonic()).wipePrivateData();

    expect(() => new Prover().signInput(unsignedTx, 0, neuteredKey as ErgoHDKey)).to.throw(
      "Private key is not present"
    );
  });
});

describe("Transaction proof verification", () => {
  // generate keys
  const rootKey = ErgoHDKey.fromMnemonicSync(generateMnemonic());

  // mock inputs
  const input = mockUTxO({
    value: 1_000_000_000n,
    ergoTree: rootKey.address.ergoTree
  });

  // build the unsigned transaction
  const unsignedTx = new TransactionBuilder(height)
    .from(input)
    .to(new OutputBuilder(10_000_000n, externalAddress))
    .sendChangeTo(rootKey.address)
    .payMinFee()
    .build();

  // sign
  const signedTx = new Prover().signTransaction(unsignedTx, [rootKey]);

  it("Should verify from bytes", () => {
    const prover = new Prover();
    const proof = signedTx.inputs[0].spendingProof?.proofBytes ?? "";

    expect(prover.verify(unsignedTx.toBytes(), proof, rootKey)).to.be.true;
  });

  it("Should verify from hex", () => {
    const prover = new Prover();
    const proof = signedTx.inputs[0].spendingProof?.proofBytes ?? "";

    expect(prover.verify(hex.encode(unsignedTx.toBytes()), proof, rootKey)).to.be.true;
  });

  it("Should verify from SignedTransaction", () => {
    const prover = new Prover();
    const proof = signedTx.inputs[0].spendingProof?.proofBytes ?? "";

    expect(prover.verify(signedTx, proof, rootKey)).to.be.true;
  });

  it("Should verify from SignedTransaction without spending proofs", () => {
    const prover = new Prover();
    const proof = signedTx.inputs[0].spendingProof?.proofBytes ?? "";
    const inputs = signedTx.inputs.map(({ boxId }) => ({ boxId, spendingProof: null }));

    // missing extensions should be handled as empty ones
    expect(prover.verify({ ...signedTx, inputs }, proof, rootKey)).to.be.true;
  });

  it("Should verify from ErgoUnsignedTransaction", () => {
    const prover = new Prover();
    const proof = signedTx.inputs[0].spendingProof?.proofBytes ?? "";

    expect(prover.verify(unsignedTx, proof, rootKey)).to.be.true;
  });

  it("Should verify from EIP12UnsignedTransaction", () => {
    const prover = new Prover();
    const proof = signedTx.inputs[0].spendingProof?.proofBytes ?? "";

    expect(prover.verify(unsignedTx.toEIP12Object(), proof, rootKey)).to.be.true;
  });

  it("Should verify from PlainObject", () => {
    const prover = new Prover();
    const proof = signedTx.inputs[0].spendingProof?.proofBytes ?? "";

    expect(prover.verify(unsignedTx.toPlainObject(), proof, rootKey)).to.be.true;
  });
});

describe("Message proof verification", () => {
  const key = ErgoHDKey.fromMnemonicSync(generateMnemonic());

  it("Should verify from bytes", () => {
    const prover = new Prover();
    const message = ErgoMessage.fromData("hello world");
    const proof = prover.signMessage(message, key);

    expect(prover.verify(message.serialize().toBytes(), proof, key)).to.be.true;
  });

  it("Should verify from hex", () => {
    const prover = new Prover();
    const message = ErgoMessage.fromData("hello world");
    const proof = prover.signMessage(message, key);

    expect(prover.verify(message.serialize().encode(hex), hex.encode(proof), key)).to.be.true;
  });

  it("Should verify from ErgoMessage", () => {
    const prover = new Prover();
    const message = ErgoMessage.fromData("hello world");
    const proof = prover.signMessage(message, key);

    expect(prover.verify(message, proof, key.publicKey)).to.be.true;
  });

  it("Should verify from Base58String", () => {
    const prover = new Prover();
    const message = ErgoMessage.fromData("hello world");
    const proof = prover.signMessage(message, key);

    expect(prover.verify(message.encode(), hex.encode(proof), key)).to.be.true;
  });
});

describe("Message signing", () => {
  const encodedMainnet = "A4dg6hh8QVypCj6gu17ufkPE9Rq1dx6drurLQGnVNJBYb2FBTc";
  const encodedTestnet = "hAYVotCmDKbyL2PCAw7AoLmsyHKQuS7E63aEoH8PrQPSVHZ9gJ";

  it("Should sign a message from data", async () => {
    // generate keys
    const rootKey = await ErgoHDKey.fromMnemonic(generateMnemonic());

    // build the message
    const message = ErgoMessage.fromData("hello world");

    // sign
    const prover = new Prover();
    const signature = prover.signMessage(message, rootKey);

    // verify
    expect(prover.verify(message, signature, rootKey)).to.be.true;
  });

  it("Should sign a message from encoded hash", async () => {
    // generate keys
    const rootKey = await ErgoHDKey.fromMnemonic(generateMnemonic());

    // build the message
    const message = ErgoMessage.decode(encodedMainnet);

    // sign
    const prover = new Prover();
    const signature = prover.signMessage(message, rootKey);

    // verify
    expect(prover.verify(encodedMainnet, signature, rootKey)).to.be.true;
    expect(prover.verify(encodedTestnet, signature, rootKey)).to.be.false;
  });

  it("Should fail to verify a message when network is changed", async () => {
    // generate keys
    const rootKey = await ErgoHDKey.fromMnemonic(generateMnemonic());

    // build the message
    const mainnetMessage = ErgoMessage.decode(encodedMainnet);

    // sign
    const prover = new Prover();
    const signature = prover.signMessage(mainnetMessage, rootKey);

    // change the network
    mainnetMessage.setNetwork(Network.Testnet);

    // verify
    expect(prover.verify(mainnetMessage, signature, rootKey)).to.be.false;
  });

  it("Should throw when trying to sign without a secret key", async () => {
    const key = await ErgoHDKey.fromMnemonic(generateMnemonic());
    const neuteredKey = key.wipePrivateData();

    // build the message
    const message = ErgoMessage.fromData("hello world");

    // sign
    const prover = new Prover();
    expect(() => prover.signMessage(message, neuteredKey as ErgoHDKey)).to.throw(
      "Private key is not present"
    );
  });
});

describe("Objects created by another copy of the core package", () => {
  const key = ErgoHDKey.fromMnemonicSync(generateMnemonic());
  const prover = new Prover();

  // the casts are needed as the classes are nominally different, due to their private members
  it("Should sign and verify transactions", () => {
    const unsignedTx = new otherCore.TransactionBuilder(height)
      .from(mockUTxO({ value: 1_000_000_000n, ergoTree: key.address.ergoTree }))
      .to(new otherCore.OutputBuilder(10_000_000n, externalAddress))
      .sendChangeTo(key.address.encode())
      .payMinFee()
      .build() as unknown as ErgoUnsignedTransaction;
    expect(unsignedTx).not.toBeInstanceOf(ErgoUnsignedTransaction);

    const signedTx = prover.signTransaction(unsignedTx, [key]);
    expect(signedTx.id).to.be.equal(unsignedTx.id);

    const signedInput = prover.signInput(unsignedTx, 0, key);
    for (const { spendingProof } of [signedTx.inputs[0], signedInput]) {
      expect(prover.verify(unsignedTx, spendingProof?.proofBytes ?? "", key)).to.be.true;
    }
  });

  it("Should sign and verify messages", () => {
    const message = otherCore.ErgoMessage.fromData("hello world") as unknown as ErgoMessage;
    expect(message).not.toBeInstanceOf(ErgoMessage);

    const proof = prover.signMessage(message, key);
    expect(prover.verify(message, proof, key)).to.be.true;
  });
});

describe("Input contents validation", () => {
  const key = ErgoHDKey.fromMnemonicSync(generateMnemonic());
  const prover = new Prover();

  const mockTx = () =>
    new TransactionBuilder(height)
      .from([
        mockUTxO({ value: 1_000_000_000n, ergoTree: key.address.ergoTree }),
        mockUTxO({ value: 1_000_000_000n, ergoTree: key.address.ergoTree })
      ])
      .withDataFrom(mockUTxO({ ergoTree: key.address.ergoTree }))
      .to(new OutputBuilder(10_000_000n, externalAddress))
      .configureSelector((selector) => selector.ensureInclusion("all"))
      .sendChangeTo(key.address)
      .payMinFee()
      .build()
      .toEIP12Object();

  const forgeries = {
    ergoTree: { ergoTree: `1b260108cd${hex.encode(key.publicKey)}7300` },
    value: { value: "1000" },
    assets: { assets: [{ tokenId: "00".repeat(32), amount: "1" }] },
    additionalRegisters: { additionalRegisters: { R4: "0402" } }
  };

  it("Should sign if all contents match", () => {
    const tx = mockTx();
    expect(() => prover.signTransaction(tx, [key])).not.to.throw();
    expect(() => prover.signInput(tx, 0, key)).not.to.throw();
  });

  it("Should throw if an input can't be serialized", () => {
    const tx = mockTx();
    tx.inputs[1].ergoTree = "zz";
    const error = `The contents of the input 1 don't match its box id: ${tx.inputs[1].boxId}`;

    expect(() => prover.signInput(tx, 0, key)).to.throw(error);
  });

  it.each(Object.entries(forgeries))("Should throw if input's %s is forged", (_, forgery) => {
    const tx = mockTx();
    Object.assign(tx.inputs[1], forgery);
    const error = `The contents of the input 1 don't match its box id: ${tx.inputs[1].boxId}`;

    expect(() => prover.signTransaction(tx, [key])).to.throw(error);
    expect(() => prover.signTransaction(tx, { 0: key, 1: key })).to.throw(error);
    expect(() => prover.signInput(tx, 1, key)).to.throw(error);

    // the proof of an honest input is also valid for the forged one
    expect(() => prover.signInput(tx, 0, key)).to.throw(error);
  });

  it("Should throw if a data input is forged", () => {
    const tx = mockTx();
    Object.assign(tx.dataInputs[0], forgeries.value);
    const error = "The contents of the data input 0 don't match its box id";

    expect(() => prover.signTransaction(tx, [key])).to.throw(error);
    expect(() => prover.signInput(tx, 0, key)).to.throw(error);
  });

  it("Should throw if an ErgoUnsignedTransaction has a forged input", () => {
    // built directly, as TransactionBuilder already rejects forged inputs
    const input = mockUTxO({ value: 1_000_000_000n, ergoTree: key.address.ergoTree });
    const forged = new ErgoUnsignedInput({ ...input, value: 1000n });
    const tx = new ErgoUnsignedTransaction([forged], [], []);

    expect(() => prover.signTransaction(tx, [key])).to.throw(
      "The contents of the input 0 don't match its box id"
    );
  });
});
