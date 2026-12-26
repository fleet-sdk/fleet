import { hex } from "@fleet-sdk/crypto";
import { describe, expect, it } from "vitest";
import { unsignedTransactionVectors } from "../_test-vectors/transactionVectors";
import { SigmaByteReader } from "../coders";
import { parseExtensionBytes, parseExtensionExpression } from "./extensionExpression";
import { OpCodes } from "./opCodes";
import { deserializeTransaction, serializeTransaction } from "./transactionSerializer";

describe("extension expression parser (accept-side verdicts)", () => {
  // v5/authored/Transaction.extension_evaluated_values.json#0 @ a5863040304f39fbbd276130bee1701e2a0c2778
  // Tuple(Vector(IntConstant(1), Upcast(IntConstant(1),SLong$))) : (Int, Long)
  const TUPLE_UPCAST_VALUE = "860204027e040205";
  const TX_V5_0 =
    "0100a19de1b5fa998df5a48630a611180690abad5270c33f23a79baba2f8840d71000100860204027e040205000001c0843d0008d3010000";

  it("accepts a tuple containing an upcast over a constant", () => {
    const parsed = parseExtensionBytes(TUPLE_UPCAST_VALUE);

    expect(parsed.typeCode).toBe(0x86);
    expect(parsed.kind).toBe("collection");
    expect(parsed.bytes).toBe(TUPLE_UPCAST_VALUE);
    expect(parsed.byteLength).toBe(8);

    const [intElement, upcastElement] = parsed.elements ?? [];

    expect(intElement?.typeCode).toBe(0x04);
    expect(intElement?.kind).toBe("constant");
    expect(intElement?.constant?.type.code).toBe(0x04);
    expect(intElement?.constant?.data).toBe(1);
    expect(intElement?.bytes).toBe("0402");
    expect(intElement?.byteLength).toBe(2);

    expect(upcastElement?.typeCode).toBe(0x7e);
    expect(upcastElement?.kind).toBe("upcast");
    expect(upcastElement?.targetTypeCode).toBe(0x05);
    expect(upcastElement?.inner?.typeCode).toBe(0x04);
    expect(upcastElement?.inner?.kind).toBe("constant");
    expect(upcastElement?.inner?.constant?.data).toBe(1);
    expect(upcastElement?.bytes).toBe("7e040205");
    expect(upcastElement?.byteLength).toBe(4);

    // Both knob treeVersion < 3 and >= 3 accept (v5#0)
    const atV2 = deserializeTransaction(hex.decode(TX_V5_0), { ergoTreeVersion: 2 });
    const atV3 = deserializeTransaction(hex.decode(TX_V5_0), { ergoTreeVersion: 3 });

    expect(atV2.inputs[0]).toMatchObject({ extension: { "0": TUPLE_UPCAST_VALUE } });
    expect(atV2).toEqual(atV3);
  });

  // v6/authored/Transaction.extension_evaluated_values.json#4 @ a5863040304f39fbbd276130bee1701e2a0c2778
  // ext-x5-coll-boolean-constants-accept#4 : Coll[Boolean] over TrueLeaf/FalseLeaf
  const COLL_BOOL_VALUE = "83020101010100";
  const TX_V6_4 =
    "0100a19de1b5fa998df5a48630a611180690abad5270c33f23a79baba2f8840d7100010083020101010100000001c0843d0008d3010000";

  it("accepts a collection of boolean constants", () => {
    const parsed = parseExtensionBytes(COLL_BOOL_VALUE);

    expect(parsed.typeCode).toBe(0x83);
    expect(parsed.kind).toBe("collection");
    expect(parsed.bytes).toBe(COLL_BOOL_VALUE);
    expect(parsed.byteLength).toBe(7);

    const [trueElement, falseElement] = parsed.elements ?? [];

    expect(trueElement?.typeCode).toBe(0x01);
    expect(trueElement?.kind).toBe("constant");
    expect(trueElement?.constant?.type.code).toBe(0x01);
    expect(trueElement?.constant?.data).toBe(true);
    expect(trueElement?.bytes).toBe("0101");
    expect(trueElement?.byteLength).toBe(2);

    expect(falseElement?.typeCode).toBe(0x01);
    expect(falseElement?.kind).toBe("constant");
    expect(falseElement?.constant?.type.code).toBe(0x01);
    expect(falseElement?.constant?.data).toBe(false);
    expect(falseElement?.bytes).toBe("0100");
    expect(falseElement?.byteLength).toBe(2);

    // Blessed backing: v6#4 is the basis of the treeVersion >= 3 accept column.
    const atV3 = deserializeTransaction(hex.decode(TX_V6_4), { ergoTreeVersion: 3 });
    expect(atV3.inputs[0]).toMatchObject({ extension: { "0": COLL_BOOL_VALUE } });

    // Derived backing: no blessed <3 vector exists; coll-of-constants is not
    // version-gated, so treeVersion 2 accepts exactly as treeVersion 3 does.
    const atV2 = deserializeTransaction(hex.decode(TX_V6_4), { ergoTreeVersion: 2 });
    expect(atV2.inputs[0]).toMatchObject({ extension: { "0": COLL_BOOL_VALUE } });
  });

  // v5/authored/Transaction.extension_evaluated_values.json#0 @ a5863040304f39fbbd276130bee1701e2a0c2778
  // ext-x15-tuple-upcast-below-v3-accept#0 : Upcast(IntConstant(1), SLong$)
  it("accepts an upcast over a constant and records inner and target", () => {
    const parsed = parseExtensionBytes(TUPLE_UPCAST_VALUE);
    const upcast = parsed.elements?.[1];

    expect(upcast?.typeCode).toBe(0x7e);
    expect(upcast?.kind).toBe("upcast");
    expect(upcast?.targetTypeCode).toBe(0x05);
    expect(upcast?.inner?.typeCode).toBe(0x04);
    expect(upcast?.inner?.kind).toBe("constant");
    expect(upcast?.inner?.constant?.type.code).toBe(0x04);
    expect(upcast?.inner?.constant?.data).toBe(1);
    expect(upcast?.inner?.bytes).toBe("0402");
    expect(upcast?.inner?.byteLength).toBe(2);
    expect(upcast?.bytes).toBe("7e040205");
    expect(upcast?.byteLength).toBe(4);
  });

  // v5/authored/Transaction.extension_evaluated_values.json#3 @ a5863040304f39fbbd276130bee1701e2a0c2778
  // ext-u1-tuple-upcast-height-below-v3-accept#3 : Upcast(Height$, SLong$)
  const UPCAST_HEIGHT_VALUE = "860204027ea305";

  it("accepts an upcast over a non-constant expression", () => {
    const parsed = parseExtensionBytes(UPCAST_HEIGHT_VALUE);

    expect(parsed.typeCode).toBe(0x86);
    expect(parsed.kind).toBe("collection");
    expect(parsed.byteLength).toBe(7);

    const upcast = parsed.elements?.[1];

    expect(upcast?.typeCode).toBe(0x7e);
    expect(upcast?.kind).toBe("upcast");
    expect(upcast?.targetTypeCode).toBe(0x05);
    expect(upcast?.inner?.typeCode).toBe(0xa3);
    expect(upcast?.inner?.kind).toBe("expression");
    expect(upcast?.inner?.bytes).toBe("a3");
    expect(upcast?.inner?.byteLength).toBe(1);
    expect(upcast?.bytes).toBe("7ea305");
    expect(upcast?.byteLength).toBe(3);
  });

  // v6/authored/Transaction.extension_evaluated_values.json#22 @ a5863040304f39fbbd276130bee1701e2a0c2778
  // ext-c2-coll-of-func-v3-accept#22 : Coll[(Int, Int) => Int], empty
  const COLL_OF_FUNC_VALUE = "8300700204040400";
  const TX_V6_22 =
    "0100a19de1b5fa998df5a48630a611180690abad5270c33f23a79baba2f8840d710001008300700204040400000001c0843d0008d3010000";
  // v6/authored/Transaction.extension_evaluated_values.json#23 @ a5863040304f39fbbd276130bee1701e2a0c2778
  // ext-c2-coll-of-func-one-arg-v3-accept#23 : Coll[(Int) => Int], empty
  const COLL_OF_FUNC_ONE_ARG_VALUE = "83007001040400";
  const TX_V6_23 =
    "0100a19de1b5fa998df5a48630a611180690abad5270c33f23a79baba2f8840d7100010083007001040400000001c0843d0008d3010000";

  it("accepts a collection of functions at treeVersion 3", () => {
    const parsed = parseExtensionBytes(COLL_OF_FUNC_VALUE);

    expect(parsed.typeCode).toBe(0x83);
    expect(parsed.kind).toBe("collection");
    expect(parsed.bytes).toBe(COLL_OF_FUNC_VALUE);
    expect(parsed.byteLength).toBe(8);
    expect(parsed.elements).toEqual([]);

    const oneArg = parseExtensionBytes(COLL_OF_FUNC_ONE_ARG_VALUE);

    expect(oneArg.typeCode).toBe(0x83);
    expect(oneArg.kind).toBe("collection");
    expect(oneArg.bytes).toBe(COLL_OF_FUNC_ONE_ARG_VALUE);
    expect(oneArg.byteLength).toBe(7);
    expect(oneArg.elements).toEqual([]);

    // Blessed backing: v6#22/#23 are the basis of the treeVersion >= 3 accept column.
    const atV3 = deserializeTransaction(hex.decode(TX_V6_22), { ergoTreeVersion: 3 });
    expect(atV3.inputs[0]).toMatchObject({ extension: { "0": COLL_OF_FUNC_VALUE } });

    const oneArgAtV3 = deserializeTransaction(hex.decode(TX_V6_23), { ergoTreeVersion: 3 });
    expect(oneArgAtV3.inputs[0]).toMatchObject({ extension: { "0": COLL_OF_FUNC_ONE_ARG_VALUE } });
  });

  // Constant-framed value built with `hexless value "5"` -> 040a (SInt 5).
  const CONSTANT_FRAMED_VALUE = "040a";

  it("retains the constant-framed extension path at both knob states", () => {
    const tx = structuredClone(unsignedTransactionVectors[2].json);
    tx.inputs[0].extension = { "0": CONSTANT_FRAMED_VALUE };
    const bytes = serializeTransaction(tx).toBytes();

    const withoutKnob = deserializeTransaction(bytes);
    const withKnob = deserializeTransaction(bytes, { ergoTreeVersion: 3 });

    expect(withoutKnob.inputs[0]).toMatchObject({
      boxId: tx.inputs[0].boxId,
      extension: { "0": CONSTANT_FRAMED_VALUE }
    });
    expect(withKnob).toEqual(withoutKnob);
  });
});

describe("extension expression parser (rejection-side verdicts)", () => {
  // v5/authored/Transaction.extension_evaluated_values.json#1 @ a5863040304f39fbbd276130bee1701e2a0c2778
  // ext-c2-coll-of-func-below-v3-reject#1 : an empty Coll[(Int, Int) => Int]; the JVM rejects it
  // below tree v3 (rule 1008: the function type code 0x70 is not a type).
  const TX_V5_1 =
    "0100a19de1b5fa998df5a48630a611180690abad5270c33f23a79baba2f8840d710001008300700204040400000001c0843d0008d3010000";
  // v5/authored/Transaction.extension_evaluated_values.json#2 @ a5863040304f39fbbd276130bee1701e2a0c2778
  // ext-c2-coll-of-func-one-arg-below-v3-reject#2 : the same with Coll[(Int) => Int].
  const TX_V5_2 =
    "0100a19de1b5fa998df5a48630a611180690abad5270c33f23a79baba2f8840d7100010083007001040400000001c0843d0008d3010000";

  it("rejects a collection of functions below ergoTree version 3", () => {
    expect(() => deserializeTransaction(hex.decode(TX_V5_1), { ergoTreeVersion: 2 })).toThrow(
      /^Parsing error: Collection of function type requires ergoTree version 3 or above\.$/
    );
    expect(() => deserializeTransaction(hex.decode(TX_V5_2), { ergoTreeVersion: 2 })).toThrow(
      /^Parsing error: Collection of function type requires ergoTree version 3 or above\.$/
    );
  });

  // v6/authored/Transaction.extension_evaluated_values.json#16 @ a5863040304f39fbbd276130bee1701e2a0c2778
  // ext-n2-height-reject#16 : v = a3, bare HEIGHT — not an EvaluatedValue, so the JVM rejects it
  // at both tree versions (ClassCastException Height$ -> EvaluatedValue).
  const TX_V6_16 =
    "0100a19de1b5fa998df5a48630a611180690abad5270c33f23a79baba2f8840d71000100a3000001c0843d0008d3010000";

  it("rejects bare HEIGHT at the extension root", () => {
    expect(() => deserializeTransaction(hex.decode(TX_V6_16), { ergoTreeVersion: 2 })).toThrow(
      /^Parsing error: HEIGHT is not allowed at the extension root\.$/
    );
    expect(() => deserializeTransaction(hex.decode(TX_V6_16), { ergoTreeVersion: 3 })).toThrow(
      /^Parsing error: HEIGHT is not allowed at the extension root\.$/
    );
  });

  // v6/authored/Transaction.extension_evaluated_values.json#0 @ a5863040304f39fbbd276130bee1701e2a0c2778
  // ext-x1-trueleaf-accept#0 : v = 7f, TrueLeaf. Blessed accept; fleet diverges (see test).
  const TX_V6_0 =
    "0100a19de1b5fa998df5a48630a611180690abad5270c33f23a79baba2f8840d710001007f000001c0843d0008d3010000";
  // v6/authored/Transaction.extension_evaluated_values.json#1 @ a5863040304f39fbbd276130bee1701e2a0c2778
  // ext-x2-falseleaf-accept#1 : v = 80, FalseLeaf. Blessed accept; fleet diverges (see test).
  const TX_V6_1 =
    "0100a19de1b5fa998df5a48630a611180690abad5270c33f23a79baba2f8840d7100010080000001c0843d0008d3010000";

  it("rejects TRUE/FALSE leaves at both knob states", () => {
    // Blessed v6#0/#1 are accepts: the JVM normalizes 7f to constant True (0101) and 80 to
    // constant False (0100) — see each entry's expected_bytes_hex. Fleet intentionally diverges.
    expect(() => deserializeTransaction(hex.decode(TX_V6_0), { ergoTreeVersion: 2 })).toThrow(
      /^Parsing error: Parsing Error: Unexpected type code '0x7f'$/
    );
    expect(() => deserializeTransaction(hex.decode(TX_V6_0), { ergoTreeVersion: 3 })).toThrow(
      /^Parsing error: Parsing Error: Unexpected type code '0x7f'$/
    );
    expect(() => deserializeTransaction(hex.decode(TX_V6_1), { ergoTreeVersion: 2 })).toThrow(
      /^Parsing error: Parsing Error: Unexpected type code '0x80'$/
    );
    expect(() => deserializeTransaction(hex.decode(TX_V6_1), { ergoTreeVersion: 3 })).toThrow(
      /^Parsing error: Parsing Error: Unexpected type code '0x80'$/
    );
  });

  // v6/authored/Transaction.extension_evaluated_values.json#15 @ a5863040304f39fbbd276130bee1701e2a0c2778
  // ext-n1-placeholder-reject#15 : a bare ConstantPlaceholder (tag 0x73). The JVM rejects it
  // (ArrayIndexOutOfBounds at byte 38); fleet errors on the unknown type code.
  const TX_V6_15 =
    "0100a19de1b5fa998df5a48630a611180690abad5270c33f23a79baba2f8840d710001007300000001c0843d0008d3010000";
  // v6/authored/Transaction.extension_evaluated_values.json#18 @ a5863040304f39fbbd276130bee1701e2a0c2778
  // ext-n4-tuple-placeholder-reject#18 : a tuple containing a ConstantPlaceholder element. The
  // JVM rejects it too (ArrayIndexOutOfBounds at byte 42); fleet errors inside the tuple.
  const TX_V6_18 =
    "0100a19de1b5fa998df5a48630a611180690abad5270c33f23a79baba2f8840d71000100860204027300000001c0843d0008d3010000";

  it("rejects a ConstantPlaceholder at both knob states", () => {
    expect(() => deserializeTransaction(hex.decode(TX_V6_15), { ergoTreeVersion: 2 })).toThrow(
      /^Parsing error: Parsing Error: Unexpected type code '0x73'$/
    );
    expect(() => deserializeTransaction(hex.decode(TX_V6_15), { ergoTreeVersion: 3 })).toThrow(
      /^Parsing error: Parsing Error: Unexpected type code '0x73'$/
    );
    expect(() => deserializeTransaction(hex.decode(TX_V6_18), { ergoTreeVersion: 2 })).toThrow(
      /^Parsing error: Parsing Error: Unexpected type code '0x73'$/
    );
    expect(() => deserializeTransaction(hex.decode(TX_V6_18), { ergoTreeVersion: 3 })).toThrow(
      /^Parsing error: Parsing Error: Unexpected type code '0x73'$/
    );
  });

  // v6/authored/Transaction.extension_evaluated_values.json#19 @ a5863040304f39fbbd276130bee1701e2a0c2778
  // ext-n5-tuple-getvar-reject#19 : a tuple containing a GetVar element (tag 0xe3). The JVM
  // rejects the V6 type in a context extension (rule 1019 at byte 43); fleet errors on the tag.
  const TX_V6_19 =
    "0100a19de1b5fa998df5a48630a611180690abad5270c33f23a79baba2f8840d7100010086020402e30004000001c0843d0008d3010000";

  it("rejects a GetVar expression at both knob states", () => {
    expect(() => deserializeTransaction(hex.decode(TX_V6_19), { ergoTreeVersion: 2 })).toThrow(
      /^Parsing error: Parsing Error: Unexpected type code '0xe3'$/
    );
    expect(() => deserializeTransaction(hex.decode(TX_V6_19), { ergoTreeVersion: 3 })).toThrow(
      /^Parsing error: Parsing Error: Unexpected type code '0xe3'$/
    );
  });
});

describe("extension expression parser (malformed input)", () => {
  // v5/authored/Transaction.extension_evaluated_values.json#0 @ a5863040304f39fbbd276130bee1701e2a0c2778
  // ext-x15-tuple-upcast-below-v3-accept#0 : Tuple(IntConstant(1), Upcast(IntConstant(1), SLong$)).
  const TUPLE_UPCAST_VALUE = "860204027e040205";
  // v5/authored/Transaction.extension_evaluated_values.json#1 @ a5863040304f39fbbd276130bee1701e2a0c2778
  // ext-c2-coll-of-func-below-v3-reject#1 : Coll[(Int, Int) => Int], empty.
  const COLL_OF_FUNC_VALUE = "8300700204040400";
  // v6/authored/Transaction.extension_evaluated_values.json#16 @ a5863040304f39fbbd276130bee1701e2a0c2778
  // ext-n2-height-reject#16 : the HEIGHT expression.
  const HEIGHT_VALUE = "a3";

  it("rejects a tuple truncated mid-element", () => {
    // Cut the cited region after the first element's type byte: its SInt data has no byte left.
    const region = hex.decode(TUPLE_UPCAST_VALUE).slice(0, 3);
    const parse = () => parseExtensionExpression(new SigmaByteReader(region));
    expect(parse).toThrow(RangeError);
    expect(parse).toThrow(/^Reading a byte at position 3 exceeds the input length of 3 bytes$/);
  });

  it("rejects an over-long VLQ count that runs past the region", () => {
    // The cited COLL count prefix re-encoded with a redundant continuation (0x80): hexless
    // confirms the reference stops at byte 2 (BufferUnderflowException); count 0's minimal
    // form is the single byte 00.
    const region = hex.decode(COLL_OF_FUNC_VALUE).slice(0, 2);
    region[1] = 0x80;
    const parse = () => parseExtensionExpression(new SigmaByteReader(region));
    expect(parse).toThrow(RangeError);
    expect(parse).toThrow(/^Reading a byte at position 2 exceeds the input length of 2 bytes$/);
  });

  it("rejects a tuple count above the remaining region bytes", () => {
    // u8 count set to the full region length — above the bytes left after tag and count, so
    // element parsing runs off the end.
    const region = hex.decode(TUPLE_UPCAST_VALUE);
    region[1] = region.length;
    const parse = () => parseExtensionExpression(new SigmaByteReader(region));
    expect(parse).toThrow(RangeError);
    expect(parse).toThrow(/^Reading a byte at position 8 exceeds the input length of 8 bytes$/);
  });

  it("rejects a type code absent from both dispatch tables", () => {
    // OpCodes.OPTION_GET (0xe4) is in neither the typeSerializer dispatch (codes <= 0x70) nor
    // the expression switch, so the terminal throw names it.
    const region = hex.decode(HEIGHT_VALUE);
    region[0] = OpCodes.OPTION_GET;
    const parse = () => parseExtensionExpression(new SigmaByteReader(region));
    expect(parse).toThrow(/^Parsing Error: Unexpected type code '0xe4'$/);
  });
});

describe("extension expression parser (cursor advance)", () => {
  // v5/authored/Transaction.extension_evaluated_values.json#0 @ a5863040304f39fbbd276130bee1701e2a0c2778
  // ext-x15-tuple-upcast-below-v3-accept#0 : Tuple(IntConstant(1), Upcast(IntConstant(1), SLong$)).
  const TUPLE_UPCAST_VALUE = "860204027e040205";

  it("lands the cursor exactly past the consumed expression", () => {
    // The appended sentinel byte turns any over-read into a bounds throw instead of a pass.
    const reader = new SigmaByteReader(new Uint8Array([...hex.decode(TUPLE_UPCAST_VALUE), 0]));
    const parsed = parseExtensionExpression(reader);
    expect(parsed.byteLength).toBe(8);
    expect(reader.cursor).toBe(parsed.byteLength);
    expect(reader.readByte()).toBe(0);
  });
});
