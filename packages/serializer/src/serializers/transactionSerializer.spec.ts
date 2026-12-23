import { isEmpty } from "@fleet-sdk/common";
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
    };

    const deserialized = deserializeTransaction(serializeTransaction(mixedTx).toBytes());
    expect(deserialized.inputs).toEqual(mixedTx.inputs);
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
});
