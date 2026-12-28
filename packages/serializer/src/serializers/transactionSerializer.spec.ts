import { type SignedTransaction, isEmpty } from "@fleet-sdk/common";
import { blake2b256, hex } from "@fleet-sdk/crypto";
import { describe, expect, it, test } from "vitest";
import { unsizedTreeTransactionVectors } from "../_test-vectors/ergoTreeVectors";
import signedTransactionVectors from "../_test-vectors/signedTransactions.json";
import {
  deserializableTxVectors,
  raffleSignedTransaction,
  unsignedTransactionVectors
} from "../_test-vectors/transactionVectors";
import { deserializeTransaction, serializeTransaction } from "./transactionSerializer";

describe("Transaction serializer", () => {
  test.each(unsignedTransactionVectors)("Should serialize unsigned transaction [$name]", (tv) => {
    const bytes = serializeTransaction(tv.json).toBytes();

    expect(hex.encode(bytes)).toBe(tv.hex);
    expect(hex.encode(blake2b256(bytes))).toBe(tv.hash);
  });

  test.each(signedTransactionVectors)("should serialize signed transaction", (tv) => {
    expect(serializeTransaction(tv.json).encode(hex)).toBe(tv.hex);
  });

  test.each(deserializableTxVectors)(
    "should roundtrip transaction serialization, case: $name",
    ({ tx }) => {
      const serialized = serializeTransaction(tx).toBytes();
      const deserialized = deserializeTransaction(serialized);

      expect(deserialized).toMatchObject(tx);
    }
  );

  it("should calculate the correct transaction id on deserialization", () => {
    const tv = raffleSignedTransaction; // signed transaction

    const serialized = serializeTransaction(tv).encode(hex);
    const deserialized = deserializeTransaction(serialized);

    expect(deserialized.id).toBe(tv.id);
  });

  test.each(unsizedTreeTransactionVectors)(
    "should deserialize signed mainnet transaction with unsized ErgoTrees [$id]",
    (tv) => {
      const tx = deserializeTransaction(tv.hex);

      expect(tx.id).toBe(tv.id);
      expect(tx.outputs.map((o) => o.boxId)).toEqual(tv.outputs.map((o) => o.boxId));
      expect(tx.outputs.map((o) => o.ergoTree.slice(0, 2))).toEqual(
        tv.outputs.map((o) => o.treeHeader)
      );
      expect(tx.outputs.map((o) => o.ergoTree.length / 2)).toEqual(
        tv.outputs.map((o) => o.treeBytes)
      );
      expect(serializeTransaction(tx).encode(hex)).toBe(tv.hex);
    }
  );

  it("should serialize if input extension is undefined", () => {
    const tv = unsignedTransactionVectors[0];
    const tx = structuredClone(tv.json);

    for (const input of tx.inputs) {
      if (isEmpty(input.extension)) {
        // @ts-expect-error intentionally setting extension to undefined
        input.extension = undefined;
      }
    }

    expect(serializeTransaction(tx).encode(hex)).toEqual(tv.hex);
  });

  it("should roundtrip transaction with SigmaProp in registers and context extension", () => {
    const sigmaPropHex = "08cd0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798";
    const tx = structuredClone(unsignedTransactionVectors[2].json);
    tx.inputs[0].extension = { "0": sigmaPropHex };
    tx.outputs[0].additionalRegisters = { R4: sigmaPropHex };

    const serialized = serializeTransaction(tx).toBytes();
    const deserialized = deserializeTransaction(serialized);

    expect(deserialized.inputs[0]).toMatchObject({
      boxId: tx.inputs[0].boxId,
      extension: { "0": sigmaPropHex }
    });
    expect(deserialized.outputs[0].additionalRegisters).toEqual({ R4: sigmaPropHex });
    expect(deserialized.outputs).toHaveLength(tx.outputs.length);
  });

  it("should preserve txId when wire ContextExtension keys are non-ascending", () => {
    const baseTx = deserializableTxVectors[0].tx;
    // Build a minimal unsigned tx wire payload with extension keys [2, 0] in non-ascending order
    const serialized = serializeTransaction({
      ...baseTx,
      inputs: [
        {
          boxId: baseTx.inputs[0].boxId,
          extension: { "0": "0402", "2": "0404" }
        }
      ]
    }).toBytes();
    // Locate extension bytes (02 00 04 02 02 04 04) and swap entries to non-ascending wire order (02 02 04 04 00 04 02)
    const hexStr = hex.encode(serialized);
    const ascExt = "02000402020404";
    const nonAscExt = "02020404000402";
    expect(hexStr).toContain(ascExt);
    const nonAscBytes = hex.decode(hexStr.replace(ascExt, nonAscExt));
    const expectedId = hex.encode(blake2b256(nonAscBytes));

    const deserialized = deserializeTransaction(nonAscBytes);
    expect(deserialized.id).toBe(expectedId);
  });

  // Wire bytes from https://github.com/mwaddip/santa/blob/59e17bcfc6901c612b8677829e1b5278d072329c/vectors/wire/v6/authored/Transaction.context_extension_duplicate_ids.json
  // Transaction and output box ids computed by the JVM node (ergo 6.0.8)
  test.each([
    {
      name: "ext-dup-ids-05-07-05-collapse#0",
      hex: "01a05d90c50251aea28100ccaa1da38004fb5a04154bfa300a600f3c10d130816a00030504020704040504060000018094ebdc030008d3010000",
      extension: { "5": "0406", "7": "0404" },
      txId: "048b3d0ce1f857b53652fa6aa06af2fa4265c857ce20998e18fbc202179752a1",
      boxId: "a20df29ac28a66b23b75711969991186d3e512cd51018ed22107838d499d3da5"
    },
    {
      name: "ext-dup-ids-07-05-07-collapse#1",
      hex: "01a05d90c50251aea28100ccaa1da38004fb5a04154bfa300a600f3c10d130816a00030704020504040704060000018094ebdc030008d3010000",
      extension: { "5": "0404", "7": "0406" },
      txId: "eaae55f0f8e2bcac774d7a25f01a1b73b28cbb4efafb5cb4b0ceb787ec9252bd",
      boxId: "9b29d14d7ecb222fa30703568ab3c3eacf20f14acb1fccf7e093cc076638054d"
    }
  ])("should compute txId from collapsed repeated ContextExtension keys [$name]", (tv) => {
    const deserialized = deserializeTransaction(tv.hex);

    expect(deserialized.id).toBe(tv.txId);
    expect(deserialized.inputs[0]).toMatchObject({ extension: tv.extension });
    expect(deserialized.outputs[0].boxId).toBe(tv.boxId);
  });

  it("should normalize all inputs to signed shape when only some inputs have proofs", () => {
    const baseTx = deserializableTxVectors[0].tx;
    const mixedTx = {
      ...baseTx,
      inputs: [
        {
          boxId: baseTx.inputs[0].boxId,
          spendingProof: { proofBytes: "deadbeef", extension: {} }
        },
        {
          boxId: baseTx.inputs[0].boxId,
          spendingProof: { proofBytes: "", extension: { "0": "0402" } }
        }
      ]
    } as SignedTransaction;

    const deserialized = deserializeTransaction(serializeTransaction(mixedTx).toBytes());
    expect(deserialized.inputs).toEqual(mixedTx.inputs);
  });

  it("should return signed inputs without proofs when signed is true", () => {
    const { boxId } = deserializableTxVectors[0].tx.inputs[0];
    const tx = {
      ...deserializableTxVectors[0].tx,
      inputs: [
        { boxId, spendingProof: { proofBytes: "", extension: {} } },
        { boxId, spendingProof: { proofBytes: "", extension: { "0": "0402" } } }
      ]
    } as SignedTransaction;
    const bytes = serializeTransaction(tx).toBytes();

    const signed = deserializeTransaction(bytes, { signed: true });
    expect(signed.inputs).toEqual(tx.inputs);
    expect(serializeTransaction(signed).toBytes()).toEqual(bytes);

    // The bytes alone can't tell these inputs from unsigned ones
    const detected = deserializeTransaction(bytes);
    expect(detected.inputs).toEqual([
      { boxId, extension: {} },
      { boxId, extension: { "0": "0402" } }
    ]);
    expect(detected.id).toBe(signed.id);
  });

  it("should return unsigned inputs and keep the id when signed is false", () => {
    const bytes = serializeTransaction(raffleSignedTransaction).toBytes();

    const unsigned = deserializeTransaction(bytes, { signed: false });
    expect(unsigned.id).toBe(raffleSignedTransaction.id);
    expect(unsigned.inputs).toEqual(
      raffleSignedTransaction.inputs.map(({ boxId, spendingProof }) => ({
        boxId,
        extension: spendingProof?.extension ?? {}
      }))
    );
  });

  it("should detect the shape when signed is undefined", () => {
    const bytes = serializeTransaction(raffleSignedTransaction).toBytes();

    expect(deserializeTransaction(bytes, { signed: undefined })).toEqual(
      deserializeTransaction(bytes)
    );
  });

  it("should reject trailing bytes after a transaction", () => {
    const serialized = serializeTransaction(deserializableTxVectors[0].tx).toBytes();
    const withTrailing = new Uint8Array(serialized.length + 1);
    withTrailing.set(serialized);
    withTrailing[serialized.length] = 0x00;

    expect(() => deserializeTransaction(withTrailing)).toThrow("Unexpected trailing bytes");
  });

  it("should enforce single-byte bounds on context extension counts and variable ids", () => {
    const baseTx = deserializableTxVectors[0].tx;
    const maxExt: Record<string, string> = {};
    for (let i = 0; i < 127; i++) {
      maxExt[i.toString()] = "0402";
    }
    const maxTx = {
      ...baseTx,
      inputs: [{ boxId: baseTx.inputs[0].boxId, extension: maxExt }]
    };
    const maxBytes = serializeTransaction(maxTx).toBytes();
    expect(deserializeTransaction(maxBytes).inputs[0]).toMatchObject({ extension: maxExt });

    expect(() =>
      serializeTransaction({
        ...baseTx,
        inputs: [
          {
            boxId: baseTx.inputs[0].boxId,
            extension: { "128": "0402" }
          }
        ]
      })
    ).toThrow("Invalid context extension variable id");

    const tooManyExt: Record<string, string> = {};
    for (let i = 0; i < 128; i++) {
      tooManyExt[i.toString()] = "0402";
    }
    expect(() =>
      serializeTransaction({
        ...baseTx,
        inputs: [{ boxId: baseTx.inputs[0].boxId, extension: tooManyExt }]
      })
    ).toThrow("Context extension entry count 128 exceeds maximum 127.");

    // 127 entries with key 127 would still fail the key bound; test negative count & key on decode
    const oneExtHex = hex.encode(
      serializeTransaction({
        ...baseTx,
        inputs: [{ boxId: baseTx.inputs[0].boxId, extension: { "0": "0402" } }]
      }).toBytes()
    );
    const negCountBytes = hex.decode(oneExtHex.replace("0001000402", "0080000402"));
    expect(() => deserializeTransaction(negCountBytes)).toThrow(
      "Negative amount of context extension values"
    );

    const negKeyBytes = hex.decode(oneExtHex.replace("0001000402", "0001800402"));
    expect(() => deserializeTransaction(negKeyBytes)).toThrow(
      "Negative id of context extension variable"
    );
  });

  it("should roundtrip a transaction with a String constant in an unsized tree", () => {
    // SANTA vector: vectors/wire/v5/authored/Transaction.jdk_utf8_decode.json, id from the JVM
    const bytes =
      "01a05d90c50251aea28100ccaa1da38004fb5a04154bfa300a600f3c10d130816a00000000018094ebdc0300d1930c660103efbfbd0c660103efbfbd010000";
    const tx = deserializeTransaction(bytes);

    expect(tx).toMatchObject({
      id: "ee6ae9ea55f417ff2071c433813f1cb9551d55c3fee42fb6ec890f95a739d86c"
    });
    expect(serializeTransaction(tx).encode(hex)).toBe(bytes);
  });

  it("should deserialize a transaction with more than 128 outputs", () => {
    // Output index 128 is the first that takes two VLQ bytes in the box id preimage; ids from the JVM
    const bytes = `0100a19de1b5fa998df5a48630a611180690abad5270c33f23a79baba2f8840d71000000008101${"c0843d0008d3010000".repeat(129)}`;
    const tx = deserializeTransaction(bytes);

    expect(tx.id).toBe("5441db257a12bee1e746b67b7bf4862acd2fa02ef10bdf9608501d78aab42d0e");
    expect(tx.outputs).toHaveLength(129);
    expect(tx.outputs[128].boxId).toBe(
      "afe031f4c4e09205ee41c6b4a74379df78702bd57af7d0738f7179907d0f3eeb"
    );
    expect(serializeTransaction(tx).encode(hex)).toBe(bytes);
  });
});
