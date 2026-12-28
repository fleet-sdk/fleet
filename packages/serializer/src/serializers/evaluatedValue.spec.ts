import { blake2b256, hex } from "@fleet-sdk/crypto";
import { describe, expect, it, test } from "vitest";
import { SigmaByteReader } from "../coders";
import { SConstant } from "../sigmaConstant";
import { deserializeBox, serializeBox } from "./boxSerializer";
import { readEvaluatedValue } from "./evaluatedValue";
import { deserializeTransaction, serializeTransaction } from "./transactionSerializer";

// One-input unsigned transaction template with input 0 extension {0: <extValue>},
// one output (1_000_000 nanoERG, SigmaProp(true), height 1, no tokens, no registers).
const TX_EXT_PREFIX = "0100a19de1b5fa998df5a48630a611180690abad5270c33f23a79baba2f8840d71000100";
const TX_EXT_SUFFIX = "000001c0843d0008d3010000";
const txWithExt = (extHex: string) => `${TX_EXT_PREFIX}${extHex}${TX_EXT_SUFFIX}`;

// One-input unsigned transaction template with one output whose R4 is <regHex>.
const TX_REG_PREFIX =
  "0100a19de1b5fa998df5a48630a611180690abad5270c33f23a79baba2f8840d710000000001c0843d0008d3010001";
const txWithReg = (regHex: string) => `${TX_REG_PREFIX}${regHex}`;

// Standalone box template with R4 = <regHex>.
const BOX_REG_PREFIX = "c0843d0008d3010001";
const BOX_REG_SUFFIX = "1d823ee9ea823cc80232a19181efad41d66849c33ed5d0d6c5750b8d60f1d66400";
const boxWithReg = (regHex: string) => `${BOX_REG_PREFIX}${regHex}${BOX_REG_SUFFIX}`;

const AVL_TREE_CONST = `64${"11".repeat(33)}072000`;
const PROVE_DLOG_CONST = "08cd0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798";

describe("EvaluatedValue in context extensions", () => {
  test.each([
    ["TrueLeaf -> Boolean constant", "7f", "0101"],
    ["FalseLeaf -> Boolean constant", "80", "0100"],
    ["GroupGenerator", "82", "82"],
    ["non-canonical root Boolean constant", "0102", "0101"],
    ["non-canonical root padded VLQ Int", "048200", "0402"],
    ["wrapped >16-bit ZigZag Short constant", "03808004", "03ffff03"],
    ["non-embedded Coll[Int] constant type -> embedded", "0c0400", "1000"],
    ["non-embedded Coll[Coll[Int]] constant type -> nested embedded", "0c1000", "1c00"],
    ["short nested Coll[Coll[Box]] prefix grows on re-encoding", "186300", "0c0c6300"],
    ["short nested Coll[Coll[(Int, Int)]] prefix grows on re-encoding", "185800", "0c0c5800"],
    ["chained short Coll^4[Box] prefix grows on re-encoding", "18186300", "0c0c0c0c6300"],
    ["non-embedded (Int, Int) constant type -> symmetric pair", "3c04040204", "580204"],
    ["Unit constant", "62", "62"],
    ["AvlTree constant", AVL_TREE_CONST, AVL_TREE_CONST],
    ["ProveDlog SigmaProp constant", PROVE_DLOG_CONST, PROVE_DLOG_CONST],
    [
      "ProveDlog SigmaProp constant with an odd-y key (prefix 0x03)",
      `08cd03${PROVE_DLOG_CONST.slice(6)}`,
      `08cd03${PROVE_DLOG_CONST.slice(6)}`
    ],
    ["COR SigmaProp constant", "089702d3d2", "089702d3d2"],
    ["CTHRESHOLD SigmaProp constant", "08980102d3d2", "08980102d3d2"],
    ["Coll[Byte] constant", "0e01aa", "0e01aa"],
    ["Coll[Boolean] constant", "0d0201", "0d0201"],
    ["Coll[Int](1) constant", "100102", "100102"],
    [
      "Box constant with R4 = TrueLeaf canonicalizes inner register",
      `63${boxWithReg("7f")}`,
      `63${boxWithReg("0101")}`
    ],
    [
      "Box constant with R4 = Tuple(TrueLeaf x3) grows by three bytes",
      `63${boxWithReg("86037f7f7f")}`,
      `63${boxWithReg("8603010101010101")}`
    ],
    [
      "Coll[Box] constant canonicalizes inner box register",
      `0c6301${boxWithReg("7f")}`,
      `0c6301${boxWithReg("0101")}`
    ],
    [
      "(Int, Box) constant canonicalizes inner box register",
      `406302${boxWithReg("7f")}`,
      `406302${boxWithReg("0101")}`
    ],
    ["Coll[Int](1, 2)", "83020404020404", "83020404020404"],
    ["Coll[Int](padded 1) canonicalizes child", "830104048200", "8301040402"],
    [
      "Coll[Int](1) with wrapped getUShort length (2^32 + 1 -> 1)",
      "838180808010040402",
      "8301040402"
    ],
    ["empty Coll[Coll[Int]] non-embedded element type", "83000c04", "830010"],
    ["empty Coll[Coll[Coll[(Int, Int)]]] short nested element type", "83001858", "83000c0c58"],
    ["empty Coll[Coll^4[Box]] chained short element type", "8300181863", "83000c0c0c0c63"],
    [
      "empty Coll[Coll[Int] => Int] canonicalizes SFunc domain",
      "830070010c040400",
      "83007001100400"
    ],
    [
      "empty Coll[Option[Int] => Int] canonicalizes SOption embeddable",
      "8300700124040400",
      "83007001280400"
    ],
    [
      "empty Coll[Option[Coll[Int]] => Int] canonicalizes SOption Coll embeddable",
      "8300700124100400",
      "83007001340400"
    ],
    [
      "empty Coll[Option[Coll[Box]] => Int] canonicalizes SOption non-embeddable Coll",
      "8300700130630400",
      "83007001240c630400"
    ],
    [
      "empty Coll[(T) => T [T]] preserves ASCII type params",
      "8300700167015467015401670154",
      "8300700167015467015401670154"
    ],
    ["empty Coll[STypeVar] with valid non-ASCII UTF-8 name", "83006702c3a9", "83006702c3a9"],
    [
      "empty Coll[(é, é, é)] constant preserves valid non-ASCII UTF-8 names",
      "0c486702c3a96702c3a96702c3a900",
      "0c486702c3a96702c3a96702c3a900"
    ],
    [
      "empty Coll[STypeVar] with BOM-prefixed valid UTF-8 name preserves BOM",
      "83006704efbbbf41",
      "83006704efbbbf41"
    ],
    [
      "empty Coll[STypeVar] with a well-formed literal U+FFFD name",
      "83006703efbfbd",
      "83006703efbfbd"
    ],
    [
      "empty Coll[(U+FFFD, Int, Int)] constant preserves a literal U+FFFD name",
      "0c486703efbfbd040400",
      "0c486703efbfbd040400"
    ],
    ["empty Coll[(Any, Any)] generic pair -> Pair1", "830060026161", "83003c6161"],
    ["empty Coll[(Int, Box)] generic pair -> Pair1 embed", "830060020463", "83004063"],
    ["empty Coll[(Box, Int)] generic pair -> Pair2 embed", "830060026304", "83004c63"],
    ["empty Coll[(Int, Int, Int)] generic triple -> Triple", "83006003040404", "830048040404"],
    [
      "empty Coll[(Int, Int, Int, Int)] generic quad -> Quadruple",
      "8300600404040404",
      "83005404040404"
    ],
    ["empty Coll[(Int^5)] generic 5-tuple", "830060050404040404", "830060050404040404"],
    ["Coll[Boolean](true, false) constants -> packed", "83020101010100", "850201"],
    ["Coll[Boolean](TrueLeaf, FalseLeaf) -> packed", "8302017f80", "850201"],
    ["empty Coll[Boolean] -> packed", "830001", "8500"],
    ["packed Coll[Boolean](true, false)", "850201", "850201"],
    ["packed Coll[Boolean] clears unused high bits", "850281", "850201"],
    ["Tuple(1, 2)", "860204020404", "860204020404"],
    ["Tuple(1, 2, 3)", "8603040204040406", "8603040204040406"],
    ["Tuple(1)", "86010402", "86010402"],
    ["empty Tuple()", "8600", "8600"],
    ["Tuple(1, GroupGenerator)", "8602040282", "8602040282"],
    ["Tuple(1, HEIGHT)", "86020402a3", "86020402a3"],
    ["Coll[Int](HEIGHT)", "830104a3", "830104a3"],
    ["Tuple(1, Upcast(1, Long))", "860204027e040205", "860204027e040205"],
    ["Tuple(1, Upcast(HEIGHT, Long))", "860204027ea305", "860204027ea305"],
    ["Tuple(Upcast(padded 1, Long)) canonicalizes inner", "86017e04820005", "86017e040205"],
    ["Tuple(Upcast(Byte(1), Short))", "86017e020103", "86017e020103"],
    ["Tuple(Upcast(Short(1), BigInt))", "86017e030206", "86017e030206"],
    ["Tuple(Downcast(BigInt(1), Byte))", "86017d06010102", "86017d06010102"],
    ["Tuple(Downcast(1L, Int))", "86017d050204", "86017d050204"],
    ["Tuple(non-canonical Boolean)", "86010102", "86010101"],
    ["Tuple(padded VLQ Int)", "8601048200", "86010402"],
    ["Tuple(TrueLeaf, FalseLeaf) canonicalizes children", "86027f80", "860201010100"],
    ["Tuple(FalseLeaf) canonicalizes its only child", "860180", "86010100"],
    ["Tuple(1, Coll[Boolean](true, false)) nested pack", "860204028302017f80", "86020402850201"],
    ["Tuple(1, dirty packed Coll[Boolean])", "86020402850281", "86020402850201"],
    ["Coll[(Int, Int)](Tuple(1, 2))", "830158860204020404", "830158860204020404"],
    ["empty Coll[(Int, Int) => Int]", "8300700204040400", "8300700204040400"],
    ["empty Coll[(Int) => Int]", "83007001040400", "83007001040400"]
  ])("parses and canonicalizes %s", (_, inputExt, expectedExt) => {
    const tx = deserializeTransaction(txWithExt(inputExt));
    const expectedTxHex = txWithExt(expectedExt);

    expect(tx.inputs[0]).toMatchObject({ extension: { "0": expectedExt } });
    expect(serializeTransaction(tx).encode(hex)).toBe(expectedTxHex);
    expect(tx.id).toBe(hex.encode(blake2b256(hex.decode(expectedTxHex))));
  });

  test.each([
    ["ConstantPlaceholder at root", "7300", /opcode '0x73' is not a valid evaluated value/],
    ["HEIGHT at root", "a3", /opcode '0xa3' is not a valid evaluated value/],
    ["Plus(1, 2) at root", "9a04020404", /opcode '0x9a' is not a valid evaluated value/],
    ["Upcast(1, Long) at root", "7e040205", /opcode '0x7e' is not a valid evaluated value/],
    ["Downcast(1L, Int) at root", "7d050204", /opcode '0x7d' is not a valid evaluated value/],
    [
      "Tuple containing ConstantPlaceholder",
      "860204027300",
      /unsupported expression '0x73' in evaluated value/
    ],
    [
      "Tuple containing GetVar[Int](0)",
      "86020402e30004",
      /unsupported expression '0xe3' in evaluated value/
    ],
    [
      "Tuple(1, 1 + 2) unmodeled expression child",
      "860204029a04020404",
      /unsupported expression '0x9a' in evaluated value/
    ],
    [
      "Coll[Long](Plus(1, 2)) unmodeled expression child",
      "8301059a04020404",
      /unsupported expression '0x9a' in evaluated value/
    ],
    [
      "Coll[Int](SELF) unmodeled expression child",
      "830104a7",
      /unsupported expression '0xa7' in evaluated value/
    ],
    [
      "Coll[Int](ExtractAmount(SELF)) unmodeled expression child",
      "830104c1a7",
      /unsupported expression '0xc1' in evaluated value/
    ],
    [
      "Tuple(ValUse(1)) unmodeled expression child",
      "86017201",
      /unsupported expression '0x72' in evaluated value/
    ],
    [
      "Tuple(BigInt(1).toUnsigned) unmodeled expression child",
      "8601db060e060101",
      /unsupported expression '0xdb' in evaluated value/
    ],
    [
      "Tuple(LogicalNot(TrueLeaf)) unmodeled expression child",
      "8601ef7f",
      /unsupported expression '0xef' in evaluated value/
    ],
    [
      "Tuple containing Upcast to UnsignedBigInt (rule 1019)",
      "86017e040209",
      /V6 type 'SUnsignedBigInt' is not allowed/
    ],
    [
      "Tuple containing Constant UnsignedBigInt(1) (rule 1019)",
      "86020402090101",
      /V6 type 'SUnsignedBigInt' is not allowed/
    ],
    [
      "Tuple with negative count 0x80 (-128)",
      `8680${"0402".repeat(128)}`,
      /negative amount of tuple elements: -128/
    ],
    ["Nested Tuple with negative count", "86018680", /negative amount of tuple elements: -128/],
    [
      "Tuple with non-numeric Upcast target",
      "860204027e040201",
      /cast target type .* not a numeric/
    ],
    ["Tuple with non-numeric Upcast operand", "86017e010105", /cast operand type .* not a numeric/],
    [
      "Tuple containing unresolvable Coll[T] constant",
      "86010c67015400",
      /Coll element type .* is not resolvable/
    ],
    [
      "Tuple containing unresolvable Coll[(Int, Int) => Int] constant",
      "860204020c70020404040000",
      /Coll element type .* is not resolvable/
    ],
    [
      "Coll[Long] holding IntConstant(1)",
      "8301050402",
      /collection element type .* does not match/
    ],
    [
      "Coll[Option[Int]] expression (rule 1019)",
      "830028",
      /V6 type 'SOption\[SInt\]' is not allowed/
    ],
    ["Coll[Header] expression (rule 1019)", "830068", /V6 type 'SHeader' is not allowed/],
    [
      "Coll[UnsignedBigInt] expression (rule 1019)",
      "830009",
      /V6 type 'SUnsignedBigInt' is not allowed/
    ],
    [
      "Coll expression with type nesting above MaxTypeDepth = 8",
      `8300${"0c".repeat(12)}04`,
      /nested type depth exceeds maximum 8/
    ],
    [
      "0-item tuple type constant rejected by TypeSerializer",
      "6000",
      /tuple type with less than 2 items/
    ],
    [
      "1-item tuple type constant rejected by TypeSerializer",
      "60010402",
      /tuple type with less than 2 items/
    ],
    [
      "1-item tuple element type in Coll expression",
      "8300600104",
      /tuple type with less than 2 items/
    ],
    [
      "malformed UTF-8 STypeVar in Coll element type fails closed",
      "83006701ff",
      /malformed type variable names are not supported/
    ],
    [
      "surrogate UTF-8 STypeVar in Coll element type fails closed",
      "83006703eda080",
      /malformed type variable names are not supported/
    ],
    [
      "ProveDlog with invalid prefix 0x01",
      `08cd01${"00".repeat(32)}`,
      /invalid group element prefix 0x1/
    ],
    [
      "ProveDlog with invalid prefix 0x05",
      `08cd05${"00".repeat(32)}`,
      /invalid group element prefix 0x5/
    ],
    [
      "ProveDlog with opcode-colliding prefix 0xd3 (TrueProp)",
      `08cdd3${"00".repeat(32)}`,
      /invalid group element prefix 0xd3/
    ],
    [
      "ProveDlog with opcode-colliding prefix 0x96 (CAND)",
      `08cd96${"00".repeat(32)}`,
      /invalid group element prefix 0x96/
    ],
    [
      "Constant UnsignedBigInt(1) (rule 1019)",
      "090101",
      /V6 type 'SUnsignedBigInt' is not allowed/
    ],
    [
      "Constant (Int, UnsignedBigInt) (rule 1019)",
      "4009020101",
      /V6 type 'SUnsignedBigInt' is not allowed/
    ],
    [
      "Constant empty Coll[Option[Int]] (rule 1019)",
      "0c2800",
      /V6 type 'SOption\[SInt\]' is not allowed/
    ],
    ["Constant empty Coll[Header] (rule 1019)", "0c6800", /V6 type 'SHeader' is not allowed/],
    ["Constant SContext (non-V6 unimplemented type)", "65", /type not implemented/],
    [
      "Coll expression count exceeding UShort (>65535)",
      "8380800404",
      /collection length 65536 is out of range 0\.\.65535/
    ],
    [
      "Coll expression count wrapping negative (-1)",
      "83ffffffff0f04",
      /collection length -1 is out of range 0\.\.65535/
    ],
    [
      "Packed bool Coll count exceeding UShort (>65535)",
      "85808004",
      /collection length 65536 is out of range 0\.\.65535/
    ]
  ])("rejects %s", (_, badExt, expectedError) => {
    expect(() => deserializeTransaction(txWithExt(badExt))).toThrow(expectedError);
  });

  it("reads a collection of 65535 items, the largest count getUShort allows", () => {
    const packed = `85ffff03${"00".repeat(8_192)}`;
    expect(readEvaluatedValue(new SigmaByteReader(packed)).hex).toBe(packed);
  });

  it("rejects empty and truncated inputs", () => {
    expect(() => readEvaluatedValue(new SigmaByteReader(""))).toThrow(/Empty constant bytes/);
    expect(() => readEvaluatedValue(new SigmaByteReader("8601"))).toThrow(
      /unexpected end of input/
    );
  });

  it("enforces exact JVM max depth 110 including data, per-branch SBox, and SigmaBoolean levels", () => {
    // IntConstant adds 1 CoreDataSerializer level: 108 tuples + Int = level 110 (accepted), 109 = 111 (rejected)
    const intAtLimit = `${"8601".repeat(108)}0402`;
    expect(readEvaluatedValue(new SigmaByteReader(intAtLimit)).hex).toBe(intAtLimit);
    expect(() => readEvaluatedValue(new SigmaByteReader(`${"8601".repeat(109)}0402`))).toThrow(
      /max depth exceeded/
    );

    // GroupGenerator does not call CoreDataSerializer: 109 tuples + 0x82 = level 110 (accepted), 110 = 111 (rejected)
    const groupGenAtLimit = `${"8601".repeat(109)}82`;
    expect(readEvaluatedValue(new SigmaByteReader(groupGenAtLimit)).hex).toBe(groupGenAtLimit);
    expect(() => readEvaluatedValue(new SigmaByteReader(`${"8601".repeat(110)}82`))).toThrow(
      /max depth exceeded/
    );

    // (Int, Int) constant adds 2 CoreDataSerializer levels: 107 tuples = 110 (accepted), 108 = 111 (rejected)
    const pairAtLimit = `${"8601".repeat(107)}580204`;
    expect(readEvaluatedValue(new SigmaByteReader(pairAtLimit)).hex).toBe(pairAtLimit);
    expect(() => readEvaluatedValue(new SigmaByteReader(`${"8601".repeat(108)}580204`))).toThrow(
      /max depth exceeded/
    );

    // SigmaBoolean adds 1 level per node: 107 nested CAND around TrueProp = 110 (accepted), 108 = 111 (rejected)
    const cand107 = `08${"9601".repeat(107)}d3`;
    expect(readEvaluatedValue(new SigmaByteReader(cand107)).hex).toBe(cand107);
    expect(() => readEvaluatedValue(new SigmaByteReader(`08${"9601".repeat(108)}d3`))).toThrow(
      /max depth exceeded/
    );

    // Constant(SBox) and Constant(Coll[SBox]) carry exact per-branch depth (here bounded by tree 0008d3)
    const nestedBoxOverLimit = `${"8601".repeat(108)}63${boxWithReg("0402")}`;
    expect(() => readEvaluatedValue(new SigmaByteReader(nestedBoxOverLimit))).toThrow(
      /max depth exceeded/
    );
    const collBoxAtLimit = `${"8601".repeat(104)}0c6301${boxWithReg("0402")}`;
    expect(readEvaluatedValue(new SigmaByteReader(collBoxAtLimit)).hex).toBe(collBoxAtLimit);
    const collBoxOverLimit = `${"8601".repeat(105)}0c6301${boxWithReg("0402")}`;
    expect(() => readEvaluatedValue(new SigmaByteReader(collBoxOverLimit))).toThrow(
      /max depth exceeded/
    );

    // Mixed-depth (SBox, Coll[SBox]) at 104 tuples: first branch reaches 110 (accepted), second reaches 111 (rejected)
    const mixedDepthAtLimit = `${"8601".repeat(104)}3c630c63${boxWithReg("0402")}00`;
    expect(readEvaluatedValue(new SigmaByteReader(mixedDepthAtLimit)).hex).toBe(mixedDepthAtLimit);
    const mixedDepthOverLimit = `${"8601".repeat(104)}3c630c63${boxWithReg("0402")}01${boxWithReg("0402")}`;
    expect(() => readEvaluatedValue(new SigmaByteReader(mixedDepthOverLimit))).toThrow(
      /max depth exceeded/
    );

    // The nested box's ErgoTree is read at the box level: `0008d3` and `080208d3` add 3 levels, `100108d37300` adds 2
    const boxNoRegs = (tree: string) => `c0843d${tree}010000${BOX_REG_SUFFIX}`;
    for (const [tree, ok] of [
      ["0008d3", 105],
      ["100108d37300", 106],
      ["1002660141" + "08d37301", 106],
      ["080208d3", 105],
      ["1807808080800808d3", 105] // nConsts = 2^31 wraps to <= 0 (empty constants), leaving root 08d3
    ] as const) {
      const atLimit = `${"8601".repeat(ok)}63${boxNoRegs(tree)}`;
      expect(readEvaluatedValue(new SigmaByteReader(atLimit)).hex).toBe(atLimit);
      expect(() =>
        readEvaluatedValue(new SigmaByteReader(`${"8601".repeat(ok + 1)}63${boxNoRegs(tree)}`))
      ).toThrow(/max depth exceeded/);
    }

    // Fleet does not validate scripts: every tree below must parse inside a nested box without throwing
    // or OOM-allocating, including those the JVM rejects, while counting walkable prefix levels.
    for (const tree of [
      "1b060109010108d3", // v3, segregated SUnsignedBigInt constant
      "1b060128010208d3", // v3, segregated SOption[SInt] constant
      "0b03090101", // v3, SUnsignedBigInt constant root
      "180205ff", // unknown constant type (degraded UnparsedErgoTree)
      "0800", // empty body (degraded UnparsedErgoTree)
      "080165", // SContext constant (rejected by the JVM: no data serializer)
      "08070c62ffffffff0f", // sized Coll[Unit] (zero-width; rejected by the JVM: count outside UShort)
      "000c62ffffffff0f", // unsized Coll[Unit] (zero-width; rejected by the JVM)
      "08090c3c6262ffffffff0f", // sized Coll[(Unit, Unit)] (zero-width; rejected by the JVM: count outside UShort)
      "08080c0c62ffffffff0f", // sized Coll[Coll[Unit]] (zero-width; rejected by the JVM: count outside UShort)
      "080a3c040c6202ffffffff0f", // sized (Int, Coll[Unit]) (contains zero-width coll; rejected by the JVM: count outside UShort)
      "08050c62ffff03", // sized degraded Coll[Unit] with an in-range count (rule 1020)
      "10045802040e01aa0d0201627300", // segregated Tuple, Coll[Byte], Coll[Bool], Unit constants
      // the JVM degrades at an invalid primitive code or v3-only type code before reading anything nested after it
      `18100215000c${"0c".repeat(8)}040008d3`,
      `080f70010c${"0c".repeat(8)}04040000`,
      `18df0102150008${"9601".repeat(108)}d308d3`,
      `1b0f0152${"0c".repeat(9)}040008d3` // v3, invalid primitive code 10 in a pair
    ]) {
      const nested = `63${boxNoRegs(tree)}`;
      expect(readEvaluatedValue(new SigmaByteReader(nested)).hex).toBe(nested);
    }
    const ubiTreeTx = txWithExt(`63${boxNoRegs("1b060109010108d3")}`);
    expect(deserializeTransaction(ubiTreeTx).id).toBe(
      hex.encode(blake2b256(hex.decode(ubiTreeTx)))
    );

    // Below v3 a size-flagged tree degrades at an SFunc or SUnsignedBigInt type code (rules 1018 and 1017):
    // the node counts and rejects nothing after it. A v3 tree reads on; an unsized tree is rejected at that code
    const deepProp = `08${"9601".repeat(107)}d3`;
    expect(() =>
      readEvaluatedValue(new SigmaByteReader(`63${boxNoRegs(`18db0101${deepProp}08d3`)}`))
    ).toThrow(/max depth exceeded/);
    for (const [gated, size] of [
      ["0c700104040000", "e201"], // empty Coll[SFunc]
      ["1500", "dd01"] // empty Coll[SUnsignedBigInt]
    ] as const) {
      for (const header of ["18", "19", "1a"]) {
        const degraded = `63${boxNoRegs(`${header}${size}02${gated}${deepProp}08d3`)}`;
        expect(readEvaluatedValue(new SigmaByteReader(degraded)).hex).toBe(degraded);
      }
      for (const tree of [`1b${size}02${gated}${deepProp}08d3`, `1002${gated}${deepProp}08d3`]) {
        expect(() => readEvaluatedValue(new SigmaByteReader(`63${boxNoRegs(tree)}`))).toThrow(
          /max depth exceeded/
        );
      }
    }

    // The gated code stops the read only when it comes before a type-depth overflow
    const overDeep = `${"0c".repeat(8)}04`;
    for (const tree of [
      `1814010c3c7001040400${overDeep}0008d3`, // segregated constant, SFunc first
      `180f010c51${overDeep}0008d3`, // (_, SUnsignedBigInt): the embeddable item is checked first
      `08110c3c7001040400${overDeep}00` // constant root
    ]) {
      const degraded = `63${boxNoRegs(tree)}`;
      expect(readEvaluatedValue(new SigmaByteReader(degraded)).hex).toBe(degraded);
    }
    for (const tree of [
      `1814010c3c${overDeep}70010404000008d3`, // overflow first
      `1b14010c3c7001040400${overDeep}0008d3`, // v3 reads SFunc and reaches the overflow
      `0b110c3c7001040400${overDeep}00` // v3 constant root
    ]) {
      expect(() => readEvaluatedValue(new SigmaByteReader(`63${boxNoRegs(tree)}`))).toThrow(
        /nested type depth exceeds maximum 8/
      );
    }

    // Coll^4[Int] (5 data levels) ahead of an unreadable SUnsignedBigInt constant: 103 tuples pass, 104 reject
    const measuredPrefix = "1b0e020c0c1c010101010209010108d3";
    const prefixAtLimit = `${"8601".repeat(103)}63${boxNoRegs(measuredPrefix)}`;
    expect(readEvaluatedValue(new SigmaByteReader(prefixAtLimit)).hex).toBe(prefixAtLimit);
    expect(() =>
      readEvaluatedValue(new SigmaByteReader(`${"8601".repeat(104)}63${boxNoRegs(measuredPrefix)}`))
    ).toThrow(/max depth exceeded/);

    // A nested type-depth overflow (> 8) inside a size-flagged tree still rejects (does not degrade on JVM)
    expect(() =>
      readEvaluatedValue(new SigmaByteReader(`63${boxNoRegs(`180e01${"0c".repeat(9)}040008d3`)}`))
    ).toThrow(/nested type depth exceeds maximum 8/);

    // Deeply nested boxes inside ErgoTree constants with constant registers parse cleanly
    let nestedBoxChain = "0402";
    for (let i = 0; i < 20; i++) {
      nestedBoxChain = `63c0843d100163c0843d0008d3010001${nestedBoxChain}${BOX_REG_SUFFIX}08d3010000${BOX_REG_SUFFIX}`;
    }
    expect(readEvaluatedValue(new SigmaByteReader(nestedBoxChain)).hex).toBe(nestedBoxChain);

    // Deeply nested input must fail with depth error rather than stack overflow
    const hugeDepth = `${"8601".repeat(5_000)}0402`;
    expect(() => readEvaluatedValue(new SigmaByteReader(hugeDepth))).toThrow(/max depth exceeded/);
    const hugeSigmaBool = `08${"9601".repeat(5_000)}d3`;
    expect(() => readEvaluatedValue(new SigmaByteReader(hugeSigmaBool))).toThrow(
      /max depth exceeded/
    );

    // SigmaBoolean depth overflow inside a nested box's sized ErgoTree must reject even when
    // truncated, followed by an invalid opcode, or deeply nested past JS stack limits
    const vlqHex = (n: number) => {
      let out = "";
      let val = n;
      do {
        let b = val & 0x7f;
        val >>>= 7;
        if (val > 0) b |= 0x80;
        out += b.toString(16).padStart(2, "0");
      } while (val > 0);
      return out;
    };
    const sizedTree = (body: string) => `08${vlqHex(body.length / 2)}${body}`;
    for (const body of [
      `08${"9601".repeat(106)}ff`,
      `08${"9601".repeat(120)}`,
      `08${"9601".repeat(20_000)}d3`
    ]) {
      expect(() =>
        readEvaluatedValue(new SigmaByteReader(`63${boxNoRegs(sizedTree(body))}`))
      ).toThrow(/max depth exceeded/);
    }
  });
});

describe("EvaluatedValue in box registers (standalone and embedded)", () => {
  test.each([
    ["GroupGenerator", "82", "82"],
    ["Coll[Int](1, 2)", "83020404020404", "83020404020404"],
    ["TrueLeaf -> Boolean constant", "7f", "0101"],
    ["FalseLeaf -> Boolean constant", "80", "0100"],
    ["Coll[Boolean](true, false) -> packed", "83020101010100", "850201"],
    ["Tuple(1, HEIGHT)", "86020402a3", "86020402a3"],
    ["Tuple(1)", "86010402", "86010402"],
    ["Tuple(1, 2)", "860204020404", "860204020404"],
    ["Coll[Int](HEIGHT)", "830104a3", "830104a3"],
    ["Coll[(Int, Int)](Tuple(1, 2))", "830158860204020404", "830158860204020404"],
    ["Coll[Byte](1, 1) node", "83020202010201", "83020202010201"]
  ])("round-trips standalone and embedded box register: %s", (_, inputReg, expectedReg) => {
    // Standalone box: boxId hashes raw received bytes (ErgoBox.scala); serializeBox emits canonical
    const rawBoxHex = boxWithReg(inputReg);
    const box = deserializeBox(rawBoxHex);
    expect(box.additionalRegisters.R4).toBe(expectedReg);
    expect("boxId" in box && box.boxId).toBe(hex.encode(blake2b256(hex.decode(rawBoxHex))));
    expect(serializeBox(box).encode(hex)).toBe(boxWithReg(expectedReg));

    // Embedded output box in transaction: tx.id and output.boxId hash canonical bytes
    const tx = deserializeTransaction(txWithReg(inputReg));
    const expectedTxHex = txWithReg(expectedReg);
    expect(tx.outputs[0].additionalRegisters.R4).toBe(expectedReg);
    expect(serializeTransaction(tx).encode(hex)).toBe(expectedTxHex);
    expect(tx.id).toBe(hex.encode(blake2b256(hex.decode(expectedTxHex))));
    expect(tx.outputs[0].boxId).toBe(
      hex.encode(
        blake2b256(serializeBox({ ...tx.outputs[0], transactionId: tx.id, index: 0 }).toBytes())
      )
    );
  });

  test.each([
    ["ConstantPlaceholder", "7300", /opcode '0x73' is not a valid evaluated value/],
    ["HEIGHT", "a3", /opcode '0xa3' is not a valid evaluated value/],
    ["Plus(1, 2)", "9a04020404", /opcode '0x9a' is not a valid evaluated value/],
    ["Upcast(1, Long)", "7e040205", /opcode '0x7e' is not a valid evaluated value/],
    ["Tuple with placeholder", "860204027300", /unsupported expression '0x73' in evaluated value/],
    ["Tuple with GetVar", "86020402e30004", /unsupported expression '0xe3' in evaluated value/],
    [
      "Tuple with negative count",
      `8680${"0402".repeat(128)}`,
      /negative amount of tuple elements: -128/
    ]
  ])("rejects invalid register value: %s", (_, badReg, expectedError) => {
    expect(() => deserializeBox(boxWithReg(badReg))).toThrow(expectedError);
    expect(() => deserializeTransaction(txWithReg(badReg))).toThrow(expectedError);
  });

  it("enforces the 4096-byte box size limit against raw rather than canonical register bytes", () => {
    // Raw output > 4096 bytes even though 0x83 Coll[Boolean](4100 TrueLeafs) shrinks to ~516 bytes
    const shrinkingOverLimit = `83842001${"7f".repeat(4_100)}`;
    expect(() => deserializeTransaction(txWithReg(shrinkingOverLimit))).toThrow(
      /exceeds maximum 4096 bytes/
    );

    // Raw output <= 4096 bytes (31 chunks of Tuple(125 TrueLeafs) + TrueLeaf = 3940 raw register bytes -> 7816 canonical bytes)
    const rawChunk = `867d${"7f".repeat(125)}`;
    const canonicalChunk = `867d${"0101".repeat(125)}`;
    const growingWithinLimit = `8620${rawChunk.repeat(31)}7f`;
    const canonicalExpanded = `8620${canonicalChunk.repeat(31)}0101`;
    const tx = deserializeTransaction(txWithReg(growingWithinLimit));
    expect(tx.outputs[0].additionalRegisters.R4).toBe(canonicalExpanded);
    expect(tx.id).toBe(hex.encode(blake2b256(hex.decode(txWithReg(canonicalExpanded)))));
  });

  it("counts a token as its 32-byte id plus the amount in the 4096-byte limit", () => {
    // One token: 33 bytes in the standalone box, 2 bytes (table index, amount) in the transaction
    const txWithTokenAndReg = (regHex: string) =>
      `0100a19de1b5fa998df5a48630a611180690abad5270c33f23a79baba2f8840d7100000001${"11".repeat(32)}01c0843d0008d30101000101${regHex}`;
    const atLimit = `0eb21f${"00".repeat(4_018)}`; // Coll[Byte] of 4018 bytes: the box is 4096 bytes
    expect(
      deserializeTransaction(txWithTokenAndReg(atLimit)).outputs[0].additionalRegisters.R4
    ).toBe(atLimit);
    expect(() => deserializeTransaction(txWithTokenAndReg(`0eb31f${"00".repeat(4_019)}`))).toThrow(
      /Serialized box size 4097 exceeds maximum 4096 bytes/
    );
  });
});

describe("EvaluatedValue depth accounting, one branch per row", () => {
  const wrap = (n: number) => "8601".repeat(n);
  const box = (tree: string, reg?: string) =>
    `c0843d${tree}0100${reg === undefined ? "00" : `01${reg}`}${BOX_REG_SUFFIX}`;

  // [value under n one-item tuples (or n nested nodes), largest n that sigma-state 6.0.7 reads]
  test.each([
    ["Coll[Int](1) constant", (n: number) => `${wrap(n)}100102`, 107],
    ["Coll[Byte] constant, read in bulk", (n: number) => `${wrap(n)}0e01aa`, 108],
    ["Coll[Boolean] constant, read in bulk", (n: number) => `${wrap(n)}0d0201`, 108],
    ["ProveDlog constant", (n: number) => `${wrap(n)}${PROVE_DLOG_CONST}`, 107],
    ["nested COR", (n: number) => `08${"9701".repeat(n)}d3`, 107],
    ["nested CTHRESHOLD", (n: number) => `08${"980101".repeat(n)}d3`, 107],
    ["Coll[Int](1) node", (n: number) => `${wrap(n)}8301040402`, 107],
    ["Upcast(1, Long)", (n: number) => `${wrap(n)}7e040205`, 107],
    [
      "Box, non-constant tree root, no register",
      (n: number) => `${wrap(n)}63${box("08017f")}`,
      107
    ],
    [
      "Box, register deeper than its tree",
      (n: number) => `${wrap(n)}63${box("08017f", "0402")}`,
      106
    ],
    ["Box, tree root (Int, Int)", (n: number) => `${wrap(n)}63${box("0803580204")}`, 105],
    ["Box, tree root Coll[Byte]", (n: number) => `${wrap(n)}63${box("08030e01aa")}`, 106],
    ["Box, tree root Coll[Boolean]", (n: number) => `${wrap(n)}63${box("08030d0201")}`, 106],
    [
      "Box, tree root Coll[Unit] with a count in range (rule 1020)",
      (n: number) => `${wrap(n)}63${box("08030c6201")}`,
      106
    ],
    [
      "Box, tree root Coll[(Unit, Unit)] with a count in range (rule 1020)",
      (n: number) => `${wrap(n)}63${box("08050c3c626201")}`,
      106
    ],
    [
      "nested CAND, each with a ProveDlog before the nested node",
      (n: number) => `08${`9602${PROVE_DLOG_CONST.slice(2)}`.repeat(n)}d3`,
      107
    ],
    [
      "Box, unparsed tree, register that is not a constant",
      (n: number) => `${wrap(n)}63${box("180205ff", "82")}`,
      107
    ],
    [
      "Box, constants flag with no constants, constant tree root",
      (n: number) => `${wrap(n)}63${box("100008d3")}`,
      105
    ],
    [
      "Box, sized v3 tree, root constant of a function type",
      (n: number) => `${wrap(n)}63${box("0b057001040400")}`,
      106
    ],
    [
      "Box, sized v0 tree, constant after an empty Coll[PreHeader] (0x69 is not a v3-only code)",
      (n: number) => `${wrap(n)}63${box("180a020c6900089601d37301")}`,
      105
    ],
    [
      "Box, tree constant Coll[Int] with a count of 2^32 + 1, read as one item",
      (n: number) => `${wrap(n)}63${box("181002108180808010020896019601d37301")}`,
      104
    ]
  ] as const)("%s: read at the limit, rejected one level deeper", (_, make, ok) => {
    const atLimit = make(ok);
    expect(readEvaluatedValue(new SigmaByteReader(atLimit)).hex).toBe(atLimit);
    expect(() => readEvaluatedValue(new SigmaByteReader(make(ok + 1)))).toThrow(
      /max depth exceeded/
    );
  });

  it("reads boxes nested through a tree constant and an expression-framed register once per level", () => {
    let chain = "0402";
    for (let i = 0; i < 24; i++) {
      chain = `63c0843d100163c0843d0008d30100018601${chain}${BOX_REG_SUFFIX}08d3010000${BOX_REG_SUFFIX}`;
    }
    expect(readEvaluatedValue(new SigmaByteReader(chain)).hex).toBe(chain);
  });

  it("bounds SigmaBoolean nesting at 110 wherever a constant is read", () => {
    const nested = (n: number) => `08${"9601".repeat(n)}d3`;
    expect(SConstant.from(nested(109)).toHex()).toBe(nested(109));
    expect(() => SConstant.from(nested(110))).toThrow(/max depth exceeded/);
  });

  it("applies the 4096-byte limit at the byte", () => {
    const atLimit = `0ed31f${"00".repeat(4_051)}`; // Coll[Byte] of 4051 bytes: the box is 4096 bytes
    expect(deserializeTransaction(txWithReg(atLimit)).outputs[0].additionalRegisters.R4).toBe(
      atLimit
    );
    expect(() => deserializeTransaction(txWithReg(`0ed41f${"00".repeat(4_052)}`))).toThrow(
      /Serialized box size 4097 exceeds maximum 4096 bytes/
    );
  });
});
