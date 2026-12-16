import { hex } from "@fleet-sdk/crypto";
import { describe, expect, it } from "vitest";
import { SigmaByteReader } from "../coders";
import { SConstant } from "../sigmaConstant";
import { skipExpression } from "./expressionSkipper";

const JUNK = "deadbeefcafe";
const HEIGHT = "a3";
const INT = "0402";
const TRUE = "0101";
const GE = `02${"11".repeat(32)}`; // compressed point shaped bytes, not validated while skipping

function consumed(expressionHex: string, trailing = JUNK): number {
  const reader = new SigmaByteReader(expressionHex + trailing);
  skipExpression(reader);
  return reader.cursor;
}

const cases: [string, string][] = [
  // inline constants
  ["Int constant", "0402"],
  ["Long constant", "0504"],
  ["Boolean constant", "0101"],
  ["Coll[Byte] constant", "0e02abcd"],
  ["empty Coll[Byte] constant", "0e00"],
  ["Unit constant", "62"],
  ["SigmaProp ProveDlog constant", `08cd${GE}`],
  ["SigmaProp ProveDHTuple constant", `08ce${GE.repeat(4)}`],

  // placeholders, variables and blocks
  ["ConstantPlaceholder", "7300"],
  ["ConstantPlaceholder (multi-byte VLQ)", "73ac02"],
  ["ValUse", "7205"],
  ["ValDef", `d601${INT}`],
  ["BlockValue", `d801d601${INT}7201`],
  ["BlockValue without items", `d800${HEIGHT}`],
  ["FuncValue (Box arg)", "d9010163" + "7201"],
  ["FuncValue (Header arg)", "d9010168" + "7201"],
  ["FuncValue (two args)", "d902010e0205" + "7201"],
  ["FuncValue without args", `d900${HEIGHT}`],
  ["Apply", "da7201010402"],
  ["Apply without args", "da720100"],

  // no payload
  ...["a3", "a4", "a5", "a7", "ac", "82", "dd", "fe"].map((o): [string, string] => [
    `no payload 0x${o}`,
    o
  ]),

  // relation and boolean binary operations (with packed bools shortcut)
  ...["8f", "90", "91", "92", "93", "94", "ec", "ed", "f4"].flatMap((o): [string, string][] => [
    [`relation op 0x${o}`, `${o}${HEIGHT}${INT}`],
    [`relation op 0x${o} with constants`, `${o}${INT}${INT}`],
    [`relation op 0x${o} with packed bools`, `${o}8503`]
  ]),

  // arithmetic and bit operations: plain E, E
  ...[
    "99",
    "9a",
    "9c",
    "9d",
    "9e",
    "a1",
    "a2",
    "f2",
    "f3",
    "f5",
    "f6",
    "f7",
    "f8",
    "e8",
    "e9"
  ].flatMap((o): [string, string][] => [
    [`two argument op 0x${o}`, `${o}${HEIGHT}${INT}`],
    [`two argument op 0x${o} with a bool-coll tag as left`, `${o}850a${"ff03"}${INT}`]
  ]),

  // Scala-only opcodes
  ...["7f", "80", "a6"].map((o): [string, string] => [`no payload 0x${o}`, o]),
  ...["cf", "e7"].map((o): [string, string] => [`single expression 0x${o}`, `${o}${HEIGHT}`]),
  ["TaggedVariable", "7101" + "0e"],
  ["FunDef without type args", `d7010${"0"}${INT}`],
  ["FunDef with type args", `d70102670154670154${INT}`],

  // E, E
  ...["9b", "b3", "9f", "a0", "98", "e5", "ad", "b5", "ae", "af"].map((o): [string, string] => [
    `two expressions 0x${o}`,
    `${o}${HEIGHT}${INT}`
  ]),

  // E, E, E
  ...["95", "b4", "74", "b7", "b0"].map((o): [string, string] => [
    `three expressions 0x${o}`,
    `${o}${HEIGHT}${INT}${TRUE}`
  ]),
  ["ByIndex without default", `b2${HEIGHT}${INT}00`],
  ["ByIndex with default", `b2${HEIGHT}${INT}01${TRUE}`],
  ["CreateAvlTree without valueLen", `b6${INT}${INT}${INT}00`],
  ["CreateAvlTree with valueLen", `b6${INT}${INT}${INT}01${INT}`],

  // single expression
  ...[
    "96",
    "97",
    "ff",
    "b1",
    "c1",
    "c2",
    "c3",
    "c4",
    "c5",
    "c7",
    "cb",
    "cc",
    "cd",
    "d0",
    "d1",
    "e4",
    "e6",
    "ef",
    "f0",
    "f1",
    "ee",
    "7a",
    "7b",
    "7c"
  ].map((o): [string, string] => [`single expression 0x${o}`, `${o}${HEIGHT}`]),

  // sigma
  ["ProveDHTuple", `ce${HEIGHT}${HEIGHT}${HEIGHT}${HEIGHT}`],
  ["SigmaAnd", `ea02${HEIGHT}${INT}`],
  ["SigmaOr", `eb02${HEIGHT}${INT}`],
  ["SigmaAnd without items", "ea00"],

  // collections and tuples
  ["Coll", `830204${INT}${INT}`],
  ["Coll without items", "830004"],
  ["Coll of bool constants (10 bits)", "850aff03"],
  ["Coll of bool constants (8 bits)", "8508ff"],
  ["Coll of bool constants (empty)", "8500"],
  ["Tuple", `8602${HEIGHT}${INT}`],
  ["SelectField", `8c${HEIGHT}01`],
  ["Upcast", `7e${HEIGHT}05`],
  ["Downcast", `7d${HEIGHT}04`],

  // registers, variables and deserialization
  ["ExtractRegisterAs", `c6${HEIGHT}040e`],
  ["GetVar", "e3010e"],
  ["DeserializeContext", "d40e01"],
  ["DeserializeRegister without default", "d5040e00"],
  ["DeserializeRegister with default", `d5040e01${INT}`],

  // method calls
  ["PropertyCall", "db6501fe"],
  ["MethodCall without type arguments", "dc6301a7010402"],
  ["MethodCall without arguments", "dc6301a700"],
  ["MethodCall Box.getReg (type arg)", `dc6307a701${INT}0e`],
  ["MethodCall Context.getVarFromInput (type arg)", "dc650cfe020402040205"],
  ["MethodCall Global.deserialize (type arg)", `dc6a04dd01${INT}0e`],
  ["MethodCall Global.fromBigEndianBytes (type arg)", `dc6a05dd01${INT}05`],
  ["MethodCall Global.none (type arg)", "dc6a0add0004"],
  ["MethodCall on Global with other method", "dc6a01dd00"],
  ["MethodCall with getReg's method id on another type (no type arg)", `dc6407a701${INT}`]
];

describe("skipExpression", () => {
  it.each(cases)("Should consume exactly the expression: %s", (_, expression) => {
    expect(consumed(expression)).toBe(expression.length / 2);
    expect(consumed(expression, "")).toBe(expression.length / 2);
  });

  it.each(cases)("Should throw on truncated input: %s", (_, expression) => {
    for (let end = 0; end < expression.length; end += 2) {
      const reader = new SigmaByteReader(expression.slice(0, end));
      expect(() => skipExpression(reader), `${end / 2} bytes`).toThrow();
    }
  });

  it("Should skip nested expressions", () => {
    const nested = `95${`93${HEIGHT}${INT}`}${`d801d601${INT}7201`}${`83010e${"0e01aa"}`}`;
    expect(consumed(nested)).toBe(nested.length / 2);
  });

  it("Should skip nested sequences, leaving the reader at the next sibling", () => {
    const reader = new SigmaByteReader(`8602${HEIGHT}${INT}${INT}`);
    skipExpression(reader);
    skipExpression(reader);
    expect(reader.isEmpty).toBe(true);
  });

  it("Should allow up to 110 levels of nesting", () => {
    const expression = "ef".repeat(109) + TRUE;
    expect(consumed(expression)).toBe(expression.length / 2);
  });

  it("Should throw if the max depth is exceeded", () => {
    expect(() => consumed("ef".repeat(110) + TRUE)).toThrow(
      "ErgoTree parsing error: max depth exceeded"
    );
    expect(() => consumed("ef".repeat(500) + TRUE)).toThrow(
      "ErgoTree parsing error: max depth exceeded"
    );
  });

  it("Should throw if a binary operation left operand is too deep", () => {
    expect(() => consumed(`93${"ef".repeat(110)}${TRUE}${TRUE}`)).toThrow(
      "ErgoTree parsing error: max depth exceeded"
    );
  });

  it.each(["d2", "d3", "81", "de", "df", "f9", "fa", "fd", "75", "87", "8b", "b8"])(
    "Should throw for the unsupported opcode 0x%s",
    (opcode) => {
      expect(() => consumed(opcode)).toThrow(
        `ErgoTree parsing error: unsupported opcode 0x${opcode}`
      );
    }
  );

  it("Should throw on empty input", () => {
    expect(() => skipExpression(new SigmaByteReader(new Uint8Array(0)))).toThrow(
      "unexpected end of input"
    );
  });

  it("Should throw if a multi-byte VLQ is cut", () => {
    expect(() => skipExpression(new SigmaByteReader("7380"))).toThrow("unexpected end of input");
  });

  it("Should throw if packed bools are missing", () => {
    expect(() => skipExpression(new SigmaByteReader("9385"))).toThrow("unexpected end of input");
  });
});

describe("skipExpression real-world trees", () => {
  function expressionEnd(tree: string): number {
    const reader = new SigmaByteReader(tree + JUNK);
    const header = reader.readByte();
    expect(header & 0x08).toBe(0); // no size flag
    if (header & 0x10) {
      const count = reader.readUInt();
      for (let i = 0; i < count; i++) SConstant.from(reader);
    }

    skipExpression(reader);
    return reader.cursor;
  }

  const trees = [
    "10020580897a0402d19173007e730105",
    "100204c801049003d1ed91a373008fa37301",
    "00ea02d193b4cbe4e3010e040004300e1888dc65bcf63bb55e6c2bfe03b1f2b14eef7d4fe0fa32d8e8d40801",
    "100204a00b08cd0204b680ae52835e22f12fc3c51c4cd9e18852ac4f4a8131be29920678aceeeebeea02d192a39a8cc7a70173007301",
    "100204000402d805d601b2a5730000d602e4c6a70808d603db6308a7d604c1a7d605e4c6a705089592a3e4c6a70704d19683040193c27201d0720293db63087201720393c17201720493e4c67201040ec5a7d801d606b2a5730100ea02d19683060193c27201d0720293c17201e4c6a7060593e4c67201040ec5a793c27206d0720593db63087206720393c1720672047205",
    "1014040004000e208c27dd9d8a35aac1e3167d58858c0a8b4059b277da790552e37eba22df9b903504000400040204020101040205a0c21e040204080500040c040204a0c21e0402050a05c8010402d806d601b2a5730000d602b5db6501fed9010263ed93e4c67202050ec5a7938cb2db63087202730100017302d603b17202d604e4c6b272027303000605d605d90105049590720573047204e4c6b272029972057305000605d606b07202860273067307d901063c400163d803d6088c720601d6098c720801d60a8c72060286029a72097308ededed8c72080293c2b2a5720900d0cde4c6720a040792c1b2a5720900730992da720501997209730ae4c6720a0605ea02d1ededededededed93cbc27201e4c6a7060e927203730b93db63087201db6308a793e4c6720104059db07202730cd9010741639a8c720701e4c68c72070206057e72030593e4c6720105049ae4c6a70504730d92c1720199c1a77e9c9a7203730e730f058c72060292da720501998c72060173109972049d9c720473117312b2ad7202d9010763cde4c672070407e4c6b2a5731300040400"
  ];

  it.each(trees)("Should land exactly at the end of the tree [%#]", (tree) => {
    expect(expressionEnd(tree)).toBe(tree.length / 2);
  });

  it("Should skip the tree even if followed by other box data", () => {
    const reader = new SigmaByteReader(hex.decode(trees[0] + JUNK));
    reader.readByte();
    const count = reader.readUInt();
    for (let i = 0; i < count; i++) SConstant.from(reader);
    skipExpression(reader);
    expect(hex.encode(reader.readRemainingBytes())).toBe(JUNK);
  });
});
