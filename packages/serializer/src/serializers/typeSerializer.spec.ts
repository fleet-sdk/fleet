import { describe, expect, it } from "vitest";
import { SigmaByteReader } from "../coders";
import { SCollType, SFuncType, SOptionType, type SType, STypeVarType } from "../types";
import { descriptors } from "../types/descriptors";
import { typeSerializer } from "./typeSerializer";

const { int, byte, box, bool, unsignedBigInt, any, context, string, header, preHeader, global } =
  descriptors;

describe("Type deserialization", () => {
  const tv = (name: string) => new STypeVarType(name);

  // SType classes keep their state in #private fields, so toEqual() on them is
  // vacuous. Compare a readable signature instead; SFuncType.toString() omits
  // tpeParams, so append them explicitly.
  const sig = (t: SType): string =>
    t instanceof SFuncType && t.tpeParams.length > 0
      ? `${t.toString()} [${t.tpeParams.map((p) => p.toString()).join(", ")}]`
      : t.toString();

  const vectors: [string, string, SType, number][] = [
    ["Option[Int]", "28", new SOptionType(int), 1],
    ["Option[Box]", "2463", new SOptionType(box), 2],
    ["Option[Coll[Coll[Byte]]]", "241a", new SOptionType(new SCollType(new SCollType(byte))), 2],
    ["Option[Coll[Byte]]", "32", new SOptionType(new SCollType(byte)), 1],
    ["Option[Coll[Box]]", "3063", new SOptionType(new SCollType(box)), 2],
    ["SAny", "61", any, 1],
    ["SContext", "65", context, 1],
    ["SString", "66", string, 1],
    ["SHeader", "68", header, 1],
    ["SPreHeader", "69", preHeader, 1],
    ["SGlobal", "6a", global, 1],
    ["STypeVar", "670154", tv("T"), 3],
    ["SUnsignedBigInt", "09", unsignedBigInt, 1],
    ["Coll[SUnsignedBigInt]", "15", new SCollType(unsignedBigInt), 1],
    ["Box => Boolean", "70016301" + "00", new SFuncType([box], bool, []), 5],
    [
      "(T, Int) => T [T]",
      "7002670154" + "04" + "670154" + "01" + "670154",
      new SFuncType([tv("T"), int], tv("T"), [tv("T")]),
      13
    ],
    [
      "(Header, Option[Int]) => ()",
      "70026828" + "62" + "00",
      new SFuncType([header, new SOptionType(int)], descriptors.unit, []),
      6
    ]
  ];

  it.each(vectors)("$0 ($1)", (_n, h, type, cursor) => {
    const r = new SigmaByteReader(h);
    const t = typeSerializer.deserialize(r);
    expect(t).toBeInstanceOf(type.constructor);
    expect(sig(t)).toBe(sig(type));
    expect(r.cursor).toBe(cursor);
  });

  it.each(vectors)("%s with firstByte", (_n, h, type, cursor) => {
    const r = new SigmaByteReader(h.slice(2));
    const t = typeSerializer.deserialize(r, Number.parseInt(h.slice(0, 2), 16));
    expect(t).toBeInstanceOf(type.constructor);
    expect(sig(t)).toBe(sig(type));
    expect(r.cursor).toBe(cursor - 1);
  });

  it("firstByte does not consume a byte", () => {
    const r = new SigmaByteReader("ff");
    expect(typeSerializer.deserialize(r, header.code)).toBe(header);
    expect(r.cursor).toBe(0);
  });

  it("exposes type metadata", () => {
    const f = new SFuncType([int], tv("T"), [tv("T")]);
    expect(f.domain.map(sig)).toEqual(["SInt"]);
    expect(sig(f.range)).toBe("T");
    expect(f.tpeParams.map(sig)).toEqual(["T"]);
    expect(f.code).toBe(0x70);
    expect(f.embeddable).toBe(false);
    expect(tv("T").name).toBe("T");
    expect(tv("T").code).toBe(0x67);
    expect(tv("T").embeddable).toBe(false);
    expect(new SFuncType([int], int).tpeParams).toEqual([]);
    expect(new SOptionType(int).code).toBe(0x24);
    expect(unsignedBigInt.coerce("10")).toBe(10n);
    expect(unsignedBigInt.embeddable).toBe(true);
    for (const t of [
      new SOptionType(int),
      f,
      tv("T"),
      any,
      context,
      string,
      header,
      preHeader,
      global,
      unsignedBigInt
    ]) {
      expect(typeof t.toString()).toBe("string");
      expect(t.code).toBeGreaterThan(0);
    }
  });

  it("throws on unknown type codes, including the hex code", () => {
    expect(() => typeSerializer.deserialize(new SigmaByteReader("6b"))).toThrow("0x6b");
    expect(() => typeSerializer.deserialize(new SigmaByteReader(""), 0x71)).toThrow("0x71");
  });

  it("throws when SFunc type params are not STypeVar", () => {
    expect(() => typeSerializer.deserialize(new SigmaByteReader("700004" + "0104"))).toThrow(
      "STypeVar"
    );
  });

  it("enforces MaxTypeDepth = 8", () => {
    const atLimit = `${"0c".repeat(8)}1a`;
    expect(typeSerializer.deserialize(new SigmaByteReader(atLimit))).toBeInstanceOf(SCollType);

    const overLimit = `${"0c".repeat(9)}1a`;
    expect(() => typeSerializer.deserialize(new SigmaByteReader(overLimit))).toThrow(
      /nested type depth exceeds maximum 8/
    );
  });
});
