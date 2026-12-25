import { hex } from "@fleet-sdk/crypto";
import { describe, expect, it } from "vitest";
import { unsignedTransactionVectors } from "../_test-vectors/transactionVectors";
import { parseExtensionBytes } from "./extensionExpression";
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
