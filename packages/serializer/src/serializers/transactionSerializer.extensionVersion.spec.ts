import { hex } from "@fleet-sdk/crypto";
import type {
  DeserializeTransactionOptions,
  SerializeTransactionOptions
} from "@fleet-sdk/serializer";
import { describe, expect, expectTypeOf, it } from "vitest";
import signedTransactionVectors from "../_test-vectors/signedTransactions.json";
import { unsignedTransactionVectors } from "../_test-vectors/transactionVectors";
import { deserializeTransaction, serializeTransaction } from "./transactionSerializer";

describe("Transaction serializer ergoTreeVersion knob", () => {
  // Constant-framed extension value, as in the context-extension tests of
  // transactionSerializer.spec.ts.
  const txWithExt = structuredClone(unsignedTransactionVectors[2].json);
  txWithExt.inputs[0].extension = { "0": "0402" };
  const bytes = serializeTransaction(txWithExt).toBytes();

  it("exports the option types with the version knob", () => {
    expectTypeOf<SerializeTransactionOptions>().toEqualTypeOf<{ ergoTreeVersion?: number }>();
    expectTypeOf<DeserializeTransactionOptions>().toEqualTypeOf<{
      signed?: boolean;
      ergoTreeVersion?: number;
    }>();
  });

  it("deserializeTransaction accepts ergoTreeVersion without changing the parse", () => {
    const withKnob = deserializeTransaction(bytes, { ergoTreeVersion: 2 });
    const withoutKnob = deserializeTransaction(bytes);

    expect(withKnob).toEqual(withoutKnob);
  });

  it("serializeTransaction accepts ergoTreeVersion without changing the bytes", () => {
    const withKnob = serializeTransaction(txWithExt, { ergoTreeVersion: 2 }).toBytes();
    const withoutKnob = serializeTransaction(txWithExt).toBytes();

    expect(withKnob).toEqual(withoutKnob);
  });

  it("signed transactions roundtrip with ergoTreeVersion without changing the bytes", () => {
    const tv = signedTransactionVectors[1];
    const signedBytes = hex.decode(tv.hex);
    const deserialized = deserializeTransaction(tv.hex);

    expect(serializeTransaction(deserialized).toBytes()).toEqual(signedBytes);
    expect(serializeTransaction(deserialized, { ergoTreeVersion: 2 }).toBytes()).toEqual(
      signedBytes
    );
  });
});
