import type { SignedTransaction } from "@fleet-sdk/common";
import { blake2b256, hex } from "@fleet-sdk/crypto";
import type {
  DeserializeTransactionOptions,
  SerializeTransactionOptions
} from "@fleet-sdk/serializer";
import { describe, expect, expectTypeOf, it } from "vitest";
import signedTransactionVectors from "../_test-vectors/signedTransactions.json";
import {
  deserializableTxVectors,
  unsignedTransactionVectors
} from "../_test-vectors/transactionVectors";
import { parseExtensionBytes, stripUpcastForVersion } from "./extensionExpression";
import { deserializeTransaction, serializeTransaction } from "./transactionSerializer";

// Wire bytes from
// https://github.com/mwaddip/santa/blob/a5863040304f39fbbd276130bee1701e2a0c2778/vectors/wire/v5/authored/Transaction.extension_evaluated_values.json
//
// #0: Tuple(IntConstant(1), Upcast(IntConstant(1), SLong)). Below ergoTree v3 the leading Upcast
// wraps a Constant, so it strips to the bare Constant: expected_bytes_hex is 54 bytes against the
// 56-byte input (first difference at byte 40).
const V5_0_INPUT =
  "0100a19de1b5fa998df5a48630a611180690abad5270c33f23a79baba2f8840d71000100860204027e040205000001c0843d0008d3010000";
const V5_0_STRIPPED =
  "0100a19de1b5fa998df5a48630a611180690abad5270c33f23a79baba2f8840d71000100860204020402000001c0843d0008d3010000";
const V5_0_VALUE = "860204027e040205";
const V5_0_STRIPPED_VALUE = "860204020402";
//
// #3: Tuple(IntConstant(1), Upcast(HEIGHT, SLong)). The Upcast wraps HEIGHT (not a Constant), so
// below v3 the expression path re-emits the same bytes: identity against the 55-byte input (the
// entry carries no expected_bytes_hex).
const V5_3_INPUT =
  "0100a19de1b5fa998df5a48630a611180690abad5270c33f23a79baba2f8840d71000100860204027ea305000001c0843d0008d3010000";
const V5_3_VALUE = "860204027ea305";
//
// Nested shape: Tuple(IntConstant(1), Upcast(Upcast(IntConstant(1), SLong), SLong)). Below v3 the
// reference strips the inner Upcast-over-Constant down to its operand and keeps the outer opcode
// and target type (jvmprobe, sigma-state 6.0.7).
const NESTED_UPCAST_VALUE = "860204027e7e04020505";
const NESTED_UPCAST_VALUE_STRIPPED = "860204027e040205";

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

  describe("stripUpcastForVersion", () => {
    it("returns the hex unchanged when the knob is absent", () => {
      expect(stripUpcastForVersion(V5_0_VALUE, undefined)).toBe(V5_0_VALUE);
    });

    it("returns the hex unchanged at ergoTree version 3 and above", () => {
      expect(stripUpcastForVersion(V5_0_VALUE, 3)).toBe(V5_0_VALUE);
      expect(stripUpcastForVersion(V5_0_VALUE, 4)).toBe(V5_0_VALUE);
    });

    it("strips a leading Upcast over a Constant below version 3 (v5 #0)", () => {
      expect(stripUpcastForVersion(V5_0_VALUE, 2)).toBe(V5_0_STRIPPED_VALUE);
    });

    it("leaves an Upcast over HEIGHT unchanged below version 3 (v5 #3)", () => {
      expect(stripUpcastForVersion(V5_3_VALUE, 2)).toBe(V5_3_VALUE);
    });

    it("recursively strips an Upcast over a Constant nested inside another Upcast below version 3", () => {
      expect(stripUpcastForVersion(NESTED_UPCAST_VALUE, 2)).toBe(NESTED_UPCAST_VALUE_STRIPPED);
    });

    it("returns the hex unchanged when the extension value does not parse", () => {
      // The v5 #0 value cut after the tuple header and the first element's type byte: the parser
      // rejects it, and the strip must return the input unchanged rather than throw.
      const unparseable = V5_0_VALUE.slice(0, 6);
      expect(() => parseExtensionBytes(unparseable)).toThrow(RangeError);
      expect(stripUpcastForVersion(unparseable, 2)).toBe(unparseable);
    });
  });

  it("computes the transaction id over the stripped extension bytes (v5 #0)", () => {
    const tx = deserializeTransaction(V5_0_INPUT, { ergoTreeVersion: 2 });

    // The parsed record keeps the unstripped form.
    expect(tx.inputs[0]).toMatchObject({ extension: { "0": V5_0_VALUE } });

    // Regenerate the expected id from the quoted expected_bytes_hex; never transcribe the oracle id.
    const expectedId = hex.encode(blake2b256(hex.decode(V5_0_STRIPPED)));
    expect(tx.id).toBe(expectedId);
  });

  it("writes the stripped extension bytes when serializing below version 3 (v5 #0)", () => {
    const tx = deserializeTransaction(V5_0_INPUT, { ergoTreeVersion: 2 });
    const serialized = hex.encode(serializeTransaction(tx, { ergoTreeVersion: 2 }).toBytes());

    expect(serialized).toBe(V5_0_STRIPPED);
    expect(serialized).toContain(V5_0_STRIPPED_VALUE);
    expect(serialized).not.toContain("7e040205");
  });

  it("leaves an Upcast over HEIGHT unchanged below version 3 (v5 #3)", () => {
    const tx = deserializeTransaction(V5_3_INPUT, { ergoTreeVersion: 2 });
    const serialized = hex.encode(serializeTransaction(tx, { ergoTreeVersion: 2 }).toBytes());

    expect(serialized).toBe(V5_3_INPUT);
    // The id is computed over the unstripped (= input) bytes.
    expect(tx.id).toBe(hex.encode(blake2b256(hex.decode(V5_3_INPUT))));
  });

  it("writes the unstripped bytes when serializing without the knob after a knob-present deserialize (v5 #0)", () => {
    const tx = deserializeTransaction(V5_0_INPUT, { ergoTreeVersion: 2 });

    expect(hex.encode(serializeTransaction(tx).toBytes())).toBe(V5_0_INPUT);
  });

  it("round-trips a constant-framed extension value byte-identically without the knob", () => {
    const deserialized = deserializeTransaction(bytes);

    expect(hex.encode(serializeTransaction(deserialized).toBytes())).toBe(hex.encode(bytes));
  });

  it("throws when deserializing an expression-framed extension value without the knob", () => {
    expect(() => deserializeTransaction(V5_0_INPUT)).toThrow(
      "Parsing Error: Unexpected type code '0x86'"
    );
  });

  it("strips the extension bytes in a signed input's spending proof (v5 #0 value)", () => {
    const baseTx = deserializableTxVectors[0].tx;
    const signedTx = {
      ...baseTx,
      inputs: [
        {
          boxId: baseTx.inputs[0].boxId,
          spendingProof: { proofBytes: "deadbeef", extension: { "0": V5_0_VALUE } }
        }
      ]
    } as SignedTransaction;

    const serialized = hex.encode(serializeTransaction(signedTx, { ergoTreeVersion: 2 }).toBytes());
    expect(serialized).toContain(V5_0_STRIPPED_VALUE);
    expect(serialized).not.toContain("7e040205");
  });
});
