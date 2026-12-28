import { hex } from "@fleet-sdk/crypto";
import { describe, expect, it, test } from "vitest";
import * as constantVectors from "../_test-vectors/constantVectors";
import { unsizedTreeBoxVectors } from "../_test-vectors/ergoTreeVectors";
import { SigmaByteReader } from "../coders";
import { SConstant } from "../sigmaConstant";
import { serializeBox } from "./boxSerializer";
import { skipConstant } from "./dataSkipper";
import { readErgoTree } from "./ergoTreeSerializer";

function skip(bytes: string): number {
  const reader = new SigmaByteReader(bytes);
  skipConstant(reader);
  return reader.cursor;
}

const vectors = Object.values(constantVectors)
  .flat()
  .flatMap((v) => (v && typeof v === "object" && "hex" in v ? [String(v.hex)] : []));

describe("skipConstant", () => {
  it("consumes the same bytes as reading the constant", () => {
    expect(vectors.length).toBeGreaterThan(100);

    for (const bytes of vectors) {
      const reader = new SigmaByteReader(`${bytes}deadbeef`);
      SConstant.from(reader);
      expect(skip(`${bytes}deadbeef`)).toBe(reader.cursor);
    }
  });

  test.each(unsizedTreeBoxVectors)("skips a box constant [$name]", ({ box }) => {
    const bytes = `63${serializeBox(box).encode(hex)}`;
    expect(skip(`${bytes}deadbeef`)).toBe(bytes.length / 2);
  });

  it("skips a box constant with expression-framed and SString registers inside an unsized ErgoTree", () => {
    const txId = "1d823ee9ea823cc80232a19181efad41d66849c33ed5d0d6c5750b8d60f1d664";
    const boxWithGroupGen = `63c0843d0008d301000182${txId}00`;
    expect(skip(`${boxWithGroupGen}deadbeef`)).toBe(boxWithGroupGen.length / 2);

    const unsizedTree = `1001${boxWithGroupGen}08d3`;
    const reader = new SigmaByteReader(`${unsizedTree}deadbeef`);
    expect(hex.encode(readErgoTree(reader))).toBe(unsizedTree);

    // SString register inside a box constant in an unsized ErgoTree is accepted by the JVM
    const boxWithStringReg = `63c0843d0008d30100016603616263${txId}00`;
    const unsizedTreeString = `1001${boxWithStringReg}08d3`;
    expect(hex.encode(readErgoTree(new SigmaByteReader(`${unsizedTreeString}deadbeef`)))).toBe(
      unsizedTreeString
    );

    // Rule 1019 still applies to constant registers inside a box constant
    const boxWithUbiReg = `63c0843d0008d3010001090101${txId}00`;
    expect(() => skip(boxWithUbiReg)).toThrow(/V6 type 'SUnsignedBigInt' is not allowed/);
  });

  test.each([
    ["String", "6603e282ac"],
    ["malformed String", "6603eda080"],
    ["Coll[String]", "0c660203e282ac0141"],
    ["Coll[Unit]", "0c62ffffffff0f"],
    ["Coll[GroupElement]", `1302${"02".repeat(66)}`],
    ["Coll[Boolean] (10 bits)", "0d0aff03"],
    ["Long with the largest value", "05ffffffffffffffffff01"],
    ["AvlTree with value length", `64${"11".repeat(33)}07200102`],
    ["AvlTree without value length", `64${"11".repeat(33)}072000`]
  ])("skips %s", (_, bytes) => {
    expect(skip(`${bytes}deadbeef`)).toBe(bytes.length / 2);
  });

  test.each([
    ["Long above 64 bits", "05ffffffffffffffffff02", RangeError],
    ["Long with more than 10 bytes", "058080808080808080808000", RangeError],
    ["empty BigInt", "0600", RangeError],
    ["BigInt above 32 bytes", `0621${"00".repeat(33)}`, RangeError],
    ["truncated String", "6604e282ac", RangeError],
    ["Coll with an unresolvable item type", "0c67015400", "is not resolvable"],
    ["type without data", "65", "type not implemented"],
    ["box with too many registers", "63010008d300000700", "exceeds maximum 6"]
  ])("rejects %s", (_, bytes, error) => {
    expect(() => skip(bytes)).toThrow(error);
  });
});

describe("Strings in unsized trees", () => {
  test.each([
    ["inline", "00d1930c660103e282ac0c660103e282ac"],
    ["segregated", "10016603e282acd17f"]
  ])("finds the end of a tree with an %s String", (_, tree) => {
    const reader = new SigmaByteReader(`${tree}deadbeef`);
    expect(hex.encode(readErgoTree(reader))).toBe(tree);
  });
});

describe("skipConstant, register types of a box constant", () => {
  it("rejects a register type the JVM cannot write back", () => {
    const txId = "1d823ee9ea823cc80232a19181efad41d66849c33ed5d0d6c5750b8d60f1d664";
    expect(() => skip(`63c0843d0008d301000160010402${txId}00`)).toThrow(
      /tuple type with less than 2 items/
    );
  });
});
