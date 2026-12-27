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

// Wire bytes from
// https://github.com/mwaddip/santa/blob/a5863040304f39fbbd276130bee1701e2a0c2778/vectors/wire/v5/authored/Transaction.extension_evaluated_values.json
//
// #1 ext-c2-coll-of-func-below-v3-reject: Coll-of-Func extension below ergoTree v3, blessed at
// {activated: 2, ergoTree: 2} with error "errored". hexless (tree 2): the reference refuses at
// byte 39, ValidationRule(1008, non-primitive type code) <- SerializerException: Cannot
// deserialize the non-primitive type with code 112 (0x70, FuncType).
const V5_1_INPUT =
  "0100a19de1b5fa998df5a48630a611180690abad5270c33f23a79baba2f8840d710001008300700204040400000001c0843d0008d3010000";
//
// #2 ext-c2-coll-of-func-one-arg-below-v3-reject: the same gate with a one-argument function
// type. hexless (tree 2): the reference refuses at byte 39, ValidationRule(1008), same as #1.
const V5_2_INPUT =
  "0100a19de1b5fa998df5a48630a611180690abad5270c33f23a79baba2f8840d7100010083007001040400000001c0843d0008d3010000";

// Wire bytes from
// https://github.com/mwaddip/santa/blob/a5863040304f39fbbd276130bee1701e2a0c2778/vectors/wire/v6/authored/Transaction.extension_evaluated_values.json
//
// #14 ext-x15-tuple-upcast-v3-accept: Tuple(IntConstant(1), Upcast(IntConstant(1), SLong)) at
// {activated: 3, ergoTree: 3}, no expected_bytes_hex: the identity is the blessing. hexless
// (tree 3): the reference parses it and writes the same bytes back.
const V6_14_INPUT =
  "0100a19de1b5fa998df5a48630a611180690abad5270c33f23a79baba2f8840d71000100860204027e040205000001c0843d0008d3010000";
//
// #15 ext-n1-placeholder-reject: Placeholder as the extension value, error "errored". hexless
// (tree 3): the reference stops at byte 38, ArrayIndexOutOfBoundsException.
const V6_15_INPUT =
  "0100a19de1b5fa998df5a48630a611180690abad5270c33f23a79baba2f8840d710001007300000001c0843d0008d3010000";
//
// #16 ext-n2-height-reject: HEIGHT as the extension value, error "errored". hexless (tree 3):
// the reference stops at byte 37, ClassCastException: Height$ cannot be cast to EvaluatedValue.
const V6_16_INPUT =
  "0100a19de1b5fa998df5a48630a611180690abad5270c33f23a79baba2f8840d71000100a3000001c0843d0008d3010000";
//
// #17 ext-n3-plus-reject: ArithOp(+) as the extension value, error "errored". hexless (tree 3):
// the reference stops at byte 41, ClassCastException: ArithOp cannot be cast to EvaluatedValue.
const V6_17_INPUT =
  "0100a19de1b5fa998df5a48630a611180690abad5270c33f23a79baba2f8840d710001009a04020404000001c0843d0008d3010000";
//
// #18 ext-n4-tuple-placeholder-reject: Placeholder inside a tuple, error "errored". hexless
// (tree 3): the reference stops at byte 42, ArrayIndexOutOfBoundsException.
const V6_18_INPUT =
  "0100a19de1b5fa998df5a48630a611180690abad5270c33f23a79baba2f8840d71000100860204027300000001c0843d0008d3010000";
//
// #19 ext-n5-tuple-getvar-reject: GetVar of an Option-typed value inside a tuple, the rule-1019
// entry, error "errored". hexless (tree 3): the reference stops at byte 43, ValidationRule(1019)
// <- SerializerException: V6 type used in register or context var extension: Option[SInt$].
const V6_19_INPUT =
  "0100a19de1b5fa998df5a48630a611180690abad5270c33f23a79baba2f8840d7100010086020402e30004000001c0843d0008d3010000";
//
// #20 ext-n6-tuple-count-0x80-reject: tuple with element count byte 0x80, error "errored".
// hexless (tree 3): the reference stops at byte 38, NegativeArraySizeException: -128.
const V6_20_INPUT =
  "0100a19de1b5fa998df5a48630a611180690abad5270c33f23a79baba2f8840d71000100868004020402040204020402040204020402040204020402040204020402040204020402040204020402040204020402040204020402040204020402040204020402040204020402040204020402040204020402040204020402040204020402040204020402040204020402040204020402040204020402040204020402040204020402040204020402040204020402040204020402040204020402040204020402040204020402040204020402040204020402040204020402040204020402040204020402040204020402040204020402040204020402040204020402040204020402040204020402040204020402040204020402040204020402040204020402000001c0843d0008d3010000";
//
// #22 ext-c2-coll-of-func-v3-accept: the v5 #1 Coll-of-Func bytes blessed at {activated: 3,
// ergoTree: 3}, byte-identical to v5 #1. hexless (tree 3): the reference parses it and writes
// the same bytes back.
const V6_22_INPUT =
  "0100a19de1b5fa998df5a48630a611180690abad5270c33f23a79baba2f8840d710001008300700204040400000001c0843d0008d3010000";
//
// #23 ext-c2-coll-of-func-one-arg-v3-accept: the v5 #2 bytes at {activated: 3, ergoTree: 3},
// byte-identical to v5 #2. hexless (tree 3): the reference parses it and writes the same bytes back.
const V6_23_INPUT =
  "0100a19de1b5fa998df5a48630a611180690abad5270c33f23a79baba2f8840d7100010083007001040400000001c0843d0008d3010000";

// Known divergences, recorded so probes of these blessed-ACCEPT v6 entries are not misled by
// unexplained reds; no test asserts fleet reproduces them (leaf normalization is out of scope,
// and a v5-shape-pinned grammar may legitimately differ from their expected_bytes_hex):
// - #0 ext-x1-trueleaf-accept#0 / #1 ext-x2-falseleaf-accept#1: leaf framing 7f.../80...; the
//   7f... -> 0101 / 80... -> 0100 mapping was an earlier hexless probe, not re-reproduced by the
//   later probes. Both carry expected_bytes_hex.
// - #4 ext-x5-coll-boolean-constants-accept#4 / #5 ext-x6-coll-boolean-leaves-accept#5 /
//   #6 ext-x7-coll-boolean-empty-accept#6: non-identity write-back (input differs from
//   expected_bytes_hex, first difference within byte 36; mechanism uninvestigated). All three
//   carry expected_bytes_hex.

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

  it("throws when deserializing a coll-framed extension value without the knob", () => {
    expect(() => deserializeTransaction(V5_1_INPUT)).toThrow(
      "Parsing Error: Unexpected type code '0x83'"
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

  // Fixture-level gate matrix over the SANTA entries quoted above: the v6 #14 write-back
  // identity, the six v6 reject guards, and the Coll-of-Func gate's two sides.

  it("round-trips the v6 #14 tuple-upcast extension byte-identically with the knob at tree 3", () => {
    const tx = deserializeTransaction(V6_14_INPUT, { ergoTreeVersion: 3 });

    // The identity against the INPUT bytes_hex is the blessing: the entry carries no
    // expected_bytes_hex.
    expect(hex.encode(serializeTransaction(tx, { ergoTreeVersion: 3 }).toBytes())).toBe(
      V6_14_INPUT
    );
  });

  it("rejects the v6 #15 placeholder extension value under the knob at tree 3", () => {
    expect(() => deserializeTransaction(V6_15_INPUT, { ergoTreeVersion: 3 })).toThrow(
      "Parsing Error: Unexpected type code '0x73'"
    );
  });

  it("rejects the v6 #16 HEIGHT extension value under the knob at tree 3", () => {
    expect(() => deserializeTransaction(V6_16_INPUT, { ergoTreeVersion: 3 })).toThrow(
      "HEIGHT is not allowed at the extension root."
    );
  });

  it("rejects the v6 #17 ArithOp extension value under the knob at tree 3", () => {
    expect(() => deserializeTransaction(V6_17_INPUT, { ergoTreeVersion: 3 })).toThrow(
      "Parsing Error: Unexpected type code '0x9a'"
    );
  });

  it("rejects the v6 #18 in-tuple placeholder under the knob at tree 3", () => {
    expect(() => deserializeTransaction(V6_18_INPUT, { ergoTreeVersion: 3 })).toThrow(
      "Parsing Error: Unexpected type code '0x73'"
    );
  });

  it("rejects the v6 #19 Option-typed in-tuple value under the knob at tree 3", () => {
    expect(() => deserializeTransaction(V6_19_INPUT, { ergoTreeVersion: 3 })).toThrow(
      "Parsing Error: Unexpected type code '0xe3'"
    );
  });

  it("rejects the v6 #20 0x80 tuple-count extension value under the knob at tree 3", () => {
    // Blessed REJECT: the reference reads the Tuple count as a signed byte and refuses at -128.
    expect(() => deserializeTransaction(V6_20_INPUT, { ergoTreeVersion: 3 })).toThrow(
      "Negative amount of tuple elements: -128."
    );
  });

  it("rejects the v5 #1 coll-of-func extension below version 3", () => {
    // Type code 112 (0x70, FuncType) is the non-primitive type the reference refuses below v3.
    expect(() => deserializeTransaction(V5_1_INPUT, { ergoTreeVersion: 2 })).toThrow(
      "Collection of function type requires ergoTree version 3 or above."
    );
  });

  it("rejects the v5 #2 one-argument coll-of-func extension below version 3", () => {
    expect(() => deserializeTransaction(V5_2_INPUT, { ergoTreeVersion: 2 })).toThrow(
      "Collection of function type requires ergoTree version 3 or above."
    );
  });

  it("accepts the v5 #1 coll-of-func extension at version 3", () => {
    const tx = deserializeTransaction(V5_1_INPUT, { ergoTreeVersion: 3 });

    expect(tx.inputs[0]).toMatchObject({ extension: { "0": "8300700204040400" } });
  });

  it("accepts the v5 #2 one-argument coll-of-func extension at version 3", () => {
    const tx = deserializeTransaction(V5_2_INPUT, { ergoTreeVersion: 3 });

    expect(tx.inputs[0]).toMatchObject({ extension: { "0": "83007001040400" } });
  });

  it("accepts the v6 #22 coll-of-func extension at version 3", () => {
    const tx = deserializeTransaction(V6_22_INPUT, { ergoTreeVersion: 3 });

    expect(tx.inputs[0]).toMatchObject({ extension: { "0": "8300700204040400" } });
  });

  it("accepts the v6 #23 one-argument coll-of-func extension at version 3", () => {
    const tx = deserializeTransaction(V6_23_INPUT, { ergoTreeVersion: 3 });

    expect(tx.inputs[0]).toMatchObject({ extension: { "0": "83007001040400" } });
  });
});
