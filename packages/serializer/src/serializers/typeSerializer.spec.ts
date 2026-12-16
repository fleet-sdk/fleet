import { describe, expect, it } from "vitest";
import { SigmaByteReader } from "../coders";
import {
  SAnyType,
  SCollType,
  SContextType,
  SFuncType,
  SGlobalType,
  SHeaderType,
  SOptionType,
  SPreHeaderType,
  SStringType,
  STypeVarType,
  SUnsignedBigIntType
} from "../types";
import { descriptors } from "../types/descriptors";
import { typeSerializer } from "./typeSerializer";

const { int, byte, box, bool } = descriptors;

describe("Type deserialization", () => {
  const tv = (name: string) => new STypeVarType(name);

  const vectors: [string, string, unknown, number][] = [
    ["Option[Int]", "28", new SOptionType(int), 1],
    ["Option[Box]", "2463", new SOptionType(box), 2],
    ["Option[Coll[Coll[Byte]]]", "241a", new SOptionType(new SCollType(new SCollType(byte))), 2],
    ["Option[Coll[Byte]]", "32", new SOptionType(new SCollType(byte)), 1],
    ["Option[Coll[Box]]", "3063", new SOptionType(new SCollType(box)), 2],
    ["SAny", "61", new SAnyType(), 1],
    ["SContext", "65", new SContextType(), 1],
    ["SString", "66", new SStringType(), 1],
    ["SHeader", "68", new SHeaderType(), 1],
    ["SPreHeader", "69", new SPreHeaderType(), 1],
    ["SGlobal", "6a", new SGlobalType(), 1],
    ["STypeVar", "670154", tv("T"), 3],
    ["SUnsignedBigInt", "09", new SUnsignedBigIntType(), 1],
    ["Coll[SUnsignedBigInt]", "1d", new SCollType(new SUnsignedBigIntType()), 1],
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
      new SFuncType([new SHeaderType(), new SOptionType(int)], descriptors.unit, []),
      6
    ]
  ];

  it.each(vectors)("$0 ($1)", (_n, h, type, cursor) => {
    const r = new SigmaByteReader(h);
    expect(typeSerializer.deserialize(r)).toEqual(type);
    expect(r.cursor).toBe(cursor);
  });

  it.each(vectors)("%s with firstByte", (_n, h, type, cursor) => {
    const r = new SigmaByteReader(h.slice(2));
    expect(typeSerializer.deserialize(r, Number.parseInt(h.slice(0, 2), 16))).toEqual(type);
    expect(r.cursor).toBe(cursor - 1);
  });

  it("firstByte does not consume a byte", () => {
    const r = new SigmaByteReader("ff");
    expect(typeSerializer.deserialize(r, 0x68)).toEqual(new SHeaderType());
    expect(r.cursor).toBe(0);
  });

  it("exposes type metadata", () => {
    const f = new SFuncType([int], tv("T"), [tv("T")]);
    expect(f.domain).toEqual([int]);
    expect(f.range).toEqual(tv("T"));
    expect(f.tpeParams).toEqual([tv("T")]);
    expect(f.code).toBe(0x70);
    expect(f.embeddable).toBe(false);
    expect(tv("T").name).toBe("T");
    expect(tv("T").code).toBe(0x67);
    expect(tv("T").embeddable).toBe(false);
    expect(new SFuncType([int], int).tpeParams).toEqual([]);
    expect(new SOptionType(int).code).toBe(0x24);
    expect(new SUnsignedBigIntType().coerce("10")).toBe(10n);
    expect(new SUnsignedBigIntType().embeddable).toBe(true);
    for (const t of [
      new SOptionType(int),
      f,
      tv("T"),
      new SAnyType(),
      new SContextType(),
      new SStringType(),
      new SHeaderType(),
      new SPreHeaderType(),
      new SGlobalType(),
      new SUnsignedBigIntType()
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
});
