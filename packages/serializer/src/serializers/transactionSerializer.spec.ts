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
});
