import { type Box, ensureBigInt } from "@fleet-sdk/common";
import { hex } from "@fleet-sdk/crypto";
import fc from "fast-check";
import { Value$ } from "sigmastate-js/main";
import { describe, expect, it, test, vitest } from "vitest";
import { SPair } from "../dist";
import {
  avlTreeVectors,
  bigintVectors,
  boolVectors,
  byteVectors,
  collVectors,
  groupElementVectors,
  intVectors,
  longVectors,
  sBoxVectors,
  shortVectors,
  sigmaPropVectors,
  tupleTestVectors
} from "./_test-vectors/constantVectors";
import { SigmaByteReader, SigmaByteWriter } from "./coders";
import {
  MAX_I8,
  MAX_I16,
  MAX_I32,
  MAX_I64,
  MAX_I256,
  MIN_I8,
  MIN_I16,
  MIN_I32,
  MIN_I64,
  MIN_I256
} from "./coders/numRanges";
import { dataSerializer } from "./serializers";
import type { AvlTreeData } from "./serializers/avlTreeSerializer";
import { SConstant, decode, decodeAs, parse, stypeof } from "./sigmaConstant";
import type { SConstructor, SGroupElementType } from "./types";
import {
  SBigInt,
  SBool,
  SByte,
  SColl,
  SCollType,
  SGroupElement,
  SInt,
  SLong,
  SShort,
  SSigmaProp,
  STupleType,
  SUnit
} from "./types/";
import { SAvlTree, SBox, SPair as SPairCtor, STuple } from "./types/constructors";
import { descriptors } from "./types/descriptors";

describe("Primitive types serialization and parsing", () => {
  it.each(boolVectors)("Should road-trip SBool($value)", (tv) => {
    const sconst = SBool(tv.value);

    expect(sconst.toHex()).to.be.equal(tv.hex);
    expect(sconst.type.toString()).to.be.equal("SBool");
    expect(SConstant.from(tv.hex).data).to.be.equal(tv.value);
  });

  it("Should parse a non-canonical SBool byte as true, like the reference", () => {
    // sigmastate CoreDataSerializer reads SBoolean as `getUByte() != 0`, and
    // sigma-rust does the same, so a bool constant byte of 0x02 or 0xff is
    // true — only 0x00 is false. Canonical encodings (0x00/0x01) are unchanged.
    expect(SConstant.from("0100").data).to.be.equal(false);
    expect(SConstant.from("0101").data).to.be.equal(true);
    expect(SConstant.from("0102").data).to.be.equal(true);
    expect(SConstant.from("01ff").data).to.be.equal(true);
  });

  it.each(byteVectors)("Should road-trip SByte($value)", (tv) => {
    const sconst = SByte(tv.value);

    expect(sconst.toHex()).to.be.equal(tv.hex);
    expect(sconst.type.toString()).to.be.equal("SByte");
    expect(SConstant.from(tv.hex).data).to.be.equal(tv.value);
  });

  it("Should fail to serialize out-of-range SByte values", () => {
    const i8Err = "out of range for an 8-bit integer";
    // 128..255 previously serialized to a byte that parsed back negative,
    // and values >= 256 silently wrapped modulo 256 (256 became 0).
    for (const value of [128, 200, 255, 256, -129, -256]) {
      expect(() => SByte(value).toHex()).to.throw(i8Err);
    }
  });

  it.each(shortVectors)("Should road-trip SShort($value)", (tv) => {
    const sconst = SShort(tv.value);

    expect(sconst.toHex()).to.be.equal(tv.hex);
    expect(sconst.type.toString()).to.be.equal("SShort");
    expect(SConstant.from(tv.hex).data).to.be.equal(tv.value);
  });

  it.each(intVectors)("Should road-trip SInt($value)", (tv) => {
    const sconst = SInt(tv.value);

    expect(sconst.toHex()).to.be.equal(tv.hex);
    expect(sconst.type.toString()).to.be.equal("SInt");
    expect(SConstant.from(tv.hex).data).to.be.equal(tv.value);
  });

  it.each(longVectors)("Should road-trip SLong($value)", (tv) => {
    const sconst = SLong(tv.value);

    expect(sconst.toHex()).to.be.equal(tv.hex);
    expect(sconst.type.toString()).to.be.equal("SLong");
    expect(SLong(String(tv.value)).toHex()).to.be.equal(tv.hex);
    expect(SConstant.from(tv.hex).data).to.be.equal(ensureBigInt(tv.value));
  });

  it.each(bigintVectors)("Should road-trip SBigInt($value)", (tv) => {
    const sconst = SBigInt(tv.value);
    expect(sconst.toHex()).to.be.equal(tv.hex);
    expect(sconst.type.toString()).to.be.equal("SBigInt");
    expect(SBigInt(BigInt(tv.value)).toHex()).to.be.equal(tv.hex);
    expect(SConstant.from(tv.hex).data).to.be.equal(ensureBigInt(tv.value));
  });

  it("Should reject SBigInt constants that don't fit in 256 bits on deserialization", () => {
    // 45-byte BigInt test vector from sigmastate-interpreter's
    // DataSerializerSpecification: its value doesn't fit into 256 bits, so the
    // reference implementation rejects it on deserialization. Its length prefix
    // declares 45 bytes but only 44 follow, so the reader's bounds check fires
    // first; the 256-bit range check itself is covered in sigmaByteReader.spec.ts.
    const hex =
      "062d80e0ff7f02807fff72807f0a00ff7fb7c57f75c11ba2802970fd250052807fc37f6480ffff007fff18eeba44";
    expect(() => SConstant.from(hex)).to.throw(RangeError);
  });

  it.each(groupElementVectors)("Should road-trip SGroupElement($value)", (tv) => {
    const sconst = SGroupElement(tv.value);
    expect(sconst.toHex()).to.be.equal(tv.hex);
    expect(sconst.type.toString()).to.be.equal("SGroupElement");
    expect(SGroupElement(hex.decode(tv.value)).toHex()).to.be.equal(tv.hex);

    expect(SConstant.from(tv.hex).data).to.be.deep.equal(hex.decode(tv.value));
  });

  it.each(sigmaPropVectors)("Should road-trip SSigmaProp(ProveDlog($value))", (tv) => {
    const sconst = SSigmaProp(SGroupElement(tv.value));

    expect(sconst.toHex()).to.be.equal(tv.hex);
    expect(sconst.type.toString()).to.be.equal("SSigmaProp");
    expect(SSigmaProp(SGroupElement(hex.decode(tv.value))).toHex()).to.be.equal(tv.hex);

    expect(SConstant.from(tv.hex).data).to.be.deep.equal(hex.decode(tv.value));
    expect(SConstant.from(tv.hex).toHex()).to.be.equal(tv.hex);
  });

  it("Should round-trip deserialized SSigmaProp in primitive, coll, and tuple forms", () => {
    const pkHex = "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798";
    const propHex = `08cd${pkHex}`;
    expect(SConstant.from(propHex).toHex()).to.be.equal(propHex);

    const collHex = SColl(SSigmaProp, [SGroupElement(pkHex)]).toHex();
    expect(SConstant.from(collHex).toHex()).to.be.equal(collHex);

    const tupleHex = STuple(SInt(1), SSigmaProp(SGroupElement(pkHex))).toHex();
    expect(SConstant.from(tupleHex).toHex()).to.be.equal(tupleHex);
  });

  const ge = "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798";
  it.each([
    { name: "ProveDlog", prop: `cd${ge}` },
    { name: "ProveDlog(infinity)", prop: `cd${"00".repeat(33)}` },
    { name: "ProveDHTuple", prop: `ce${ge.repeat(4)}` },
    { name: "CAND", prop: `9602cd${ge}ce${ge.repeat(4)}` },
    { name: "COR", prop: `9702cd${ge}d3` },
    { name: "CTHRESHOLD", prop: `980203cd${ge}cd${ge}d2` },
    { name: "33-byte CAND", prop: `961f${"d3".repeat(31)}` },
    { name: "TrivialProp.False", prop: "d2" },
    { name: "TrivialProp.True", prop: "d3" }
  ])("Should re-serialize SSigmaProp from parsed data: $name", ({ prop }) => {
    // rebuild from data to bypass the bytes cached by SConstant.from
    const reserialize = (hex: string) => {
      const parsed = SConstant.from(hex);
      return new SConstant(parsed.type, parsed.data).toHex();
    };

    const single = `08${prop}`;
    expect(reserialize(single)).to.be.equal(single);

    const coll = `1402${prop}${prop}`;
    expect(reserialize(coll)).to.be.equal(coll);

    const tuple = `400802${prop}`; // (SInt, SSigmaProp)
    expect(reserialize(tuple)).to.be.equal(tuple);
  });

  it("Should serialize SSigmaProp from raw ProveDlog bytes, opcode included", () => {
    const sigmaProp = new SConstant(SSigmaProp(), hex.decode(`cd${ge}`));

    expect(sigmaProp.toHex()).to.be.equal(`08cd${ge}`);
    expect(sigmaProp.toHex()).to.be.equal(SSigmaProp(SGroupElement(ge)).toHex());
  });

  it.each([
    { name: "empty", bytes: [] },
    { name: "unknown opcode", bytes: [0xff] },
    { name: "short group element", bytes: [0x02, 0x79] },
    { name: "invalid group element prefix", bytes: [0x01, ...new Array(32).fill(0)] }
  ])("Should not serialize SSigmaProp from unrecognized bytes: $name", ({ bytes }) => {
    expect(() => new SConstant(SSigmaProp(), Uint8Array.from(bytes)).toHex()).to.throw(
      "Serialization error: SigmaProp operation not implemented."
    );
  });

  it("Should coerce alternative input types", () => {
    const expectedBytes = Uint8Array.from([0xde, 0xad, 0xbe, 0xef]);

    expect(SGroupElement("deadbeef").data).to.be.deep.equal(expectedBytes);
    expect(SLong("1").data).to.be.deep.equal(1n);
    expect(SBigInt("123").data).to.be.deep.equal(123n);
  });
});

describe("SigmaProp non-ProveDlog deserialization", () => {
  const pk1 = "0200205e052506a4bc22dd580b721bfa994fe954ada92e8e9469636b47f57d9477";
  const pk2 = "0200a4bffdc39c74ce1f31346dd4f47795b9dcd8cd256aab68828a4582e84d4c0e";
  const pk3 = "0200c662d546939237a0195ef8be81fb0f939285c374b3589cc5d7172c98e33b22";

  const vectors = [
    { name: "ProveDHTuple", sigma: `ce${pk1}${pk2}${pk3}${pk1}` },
    { name: "CAND", sigma: `9602cd${pk1}cd${pk2}` },
    { name: "COR", sigma: `9702cd${pk1}cd${pk2}` },
    { name: "COR nested CAND", sigma: `9702cd${pk1}9602cd${pk2}cd${pk3}` },
    {
      name: "CTHRESHOLD 2-of-3 with nested CAND",
      sigma: `980203cd${pk1}9602cd${pk2}cd${pk3}cd${pk1}`
    },
    { name: "TrivialPropTrue", sigma: "d3" },
    { name: "TrivialPropFalse", sigma: "d2" }
  ];

  it.each(vectors)("Should parse $name", ({ sigma }) => {
    // trailing byte must not be consumed
    const bytes = hex.decode(`08${sigma}ff`);
    const reader = new SigmaByteReader(bytes);
    const sconst = SConstant.from(reader);

    expect(sconst.type.toString()).to.be.equal("SSigmaProp");
    expect(sconst.data).to.be.deep.equal(hex.decode(sigma));
    expect(reader.cursor).to.be.equal(bytes.length - 1);
    expect(sconst.toHex()).to.be.equal(`08${sigma}`);
    expect(SConstant.from(`08${sigma}`).toHex()).to.be.equal(`08${sigma}`);
  });

  it("Should keep ProveDlog data as a 33-byte point", () => {
    expect(SConstant.from(`08cd${pk1}`).data).to.be.deep.equal(hex.decode(pk1));
  });

  it("Should throw on unknown SigmaBoolean opcode", () => {
    expect(() => SConstant.from("08ff")).to.throw("unexpected SigmaBoolean opcode 0xff");
    expect(() => SConstant.from("08")).to.throw(RangeError);
  });

  it("Should throw on truncated input", () => {
    // CTHRESHOLD declaring 3 children, only 2 present
    expect(() => SConstant.from(`08980203cd${pk1}cd${pk2}`)).to.throw();
    expect(() => SConstant.from(`08ce${pk1}${pk2}`)).to.throw(RangeError);
  });
});

describe("Monomorphic types serialization and parsing", () => {
  it("Should serialize SUnit", () => {
    const sUnitHex = "62";
    expect(SUnit().toHex()).toBe(sUnitHex);
    expect(SUnit().type.toString()).toBe("SUnit");
    expect(SConstant.from(sUnitHex).data).to.be.undefined;
  });
});

describe("AVL Tree serialization and parsing", () => {
  test.each(avlTreeVectors)("AVL Tree serialization", (tv) => {
    const decoded = SConstant.from(tv.hex);
    expect(decoded.type.toString()).to.be.equal("SAvlTree");
    expect(decoded.data).to.deep.equal(tv.data);
    expect(Value$.fromHex(tv.hex).data).to.deep.equal(tv.data); // confirm with sigmastate
  });

  it.each(avlTreeVectors)("AVL Tree roundtrip", (tv) => {
    const avlTree = SConstant.from<AvlTreeData>(tv.hex).data;
    expect(SAvlTree(avlTree).toHex()).to.be.equal(tv.hex);
  });

  it("Should serialize different flags", () => {
    const tree = avlTreeVectors[0].data;

    let obj = { ...tree, insertAllowed: true };
    let hex = SAvlTree(obj).toHex();
    expect(SConstant.from(hex).data).to.deep.equal(obj);
    expect(Value$.fromHex(hex).data).to.deep.equal(obj); // confirm with sigmastate

    obj = { ...tree, insertAllowed: false, updateAllowed: true };
    hex = SAvlTree(obj).toHex();
    expect(SConstant.from(hex).data).to.deep.equal(obj);
    expect(Value$.fromHex(hex).data).to.deep.equal(obj); // confirm with sigmastate

    obj = { ...tree, removeAllowed: true };
    hex = SAvlTree(obj).toHex();
    expect(SConstant.from(hex).data).to.deep.equal(obj);
    expect(Value$.fromHex(hex).data).to.deep.equal(obj); // confirm with sigmastate
  });
});

describe("SColl serialization and parsing", () => {
  it.each(collVectors)("Should serialize $name", (tv) => {
    expect(tv.sconst.toHex()).to.be.equal(tv.hex);
    expect(SConstant.from(tv.hex).data).to.be.deep.equal(tv.value);
    expect(tv.sconst.type.toString()).to.be.equal(tv.name);
  });

  it("Should coerce alternative input types", () => {
    const expectedBytes = Uint8Array.from([0xde, 0xad, 0xbe, 0xef]);
    expect(SColl(SByte, "deadbeef").data).to.be.deep.equal(expectedBytes);
    expect(SColl(SByte, "deadbeef").data).to.be.instanceOf(Uint8Array);
    expect(SColl(SByte, [222, 173, 190, 239]).data).to.be.deep.equal(expectedBytes);
    expect(SColl(SByte, Uint8Array.from([0xde, 0xad, 0xbe, 0xef])).data).to.be.deep.equal(
      expectedBytes
    );

    expect(SColl(SGroupElement, ["deadbeef"]).data).to.be.deep.equal([expectedBytes]);
    expect(SColl(SLong, ["1", 2n]).data).to.be.deep.equal([1n, 2n]);
    expect(SColl(SBigInt, ["1", 2n]).data).to.be.deep.equal([1n, 2n]);
  });

  it("Should return a Uint8Array instance when parsing SColl[SByte] type", () => {
    expect(SConstant.from("0e0a46656d616c6520233035").data).to.be.instanceof(Uint8Array);
  });

  it("Should serialize empty SColl[SByte] from empty string", () => {
    const empty = SColl(SByte, "");
    expect(empty).to.be.instanceOf(SConstant);
    expect(empty.data).to.be.instanceOf(Uint8Array);
    expect(empty.data).to.be.deep.equal(new Uint8Array());
    expect(empty.toHex()).to.be.equal("0e00");
  });

  it("Should serialize empty and non-empty collections of non-embeddable types", () => {
    const emptyAvl = new SConstant(new SCollType(descriptors.avlTree), []);
    expect(emptyAvl.toHex()).to.be.equal("0c6400");
    expect(SConstant.from("0c6400").data).to.be.deep.equal([]);
    expect(SConstant.from("0c6400").toHex()).to.be.equal("0c6400");

    const emptyBox = new SConstant(new SCollType(descriptors.box), []);
    expect(emptyBox.toHex()).to.be.equal("0c6300");
    expect(SConstant.from("0c6300").data).to.be.deep.equal([]);
    expect(SConstant.from("0c6300").toHex()).to.be.equal("0c6300");

    const emptyUnit = new SConstant(new SCollType(descriptors.unit), []);
    expect(emptyUnit.toHex()).to.be.equal("0c6200");
    expect(SConstant.from("0c6200").data).to.be.deep.equal([]);
    expect(SConstant.from("0c6200").toHex()).to.be.equal("0c6200");

    const avlColl = new SConstant(new SCollType(descriptors.avlTree), [avlTreeVectors[0].data]);
    expect(SConstant.from(avlColl.toHex()).data).to.be.deep.equal([avlTreeVectors[0].data]);

    const boxColl = new SConstant(new SCollType(descriptors.box), [sBoxVectors[0].value]);
    expect(boxColl.toHex()).to.be.equal(`0c6301${sBoxVectors[0].hex.slice(2)}`);
    expect(SConstant.from(boxColl.toHex()).toHex()).to.be.equal(boxColl.toHex());
  });

  it("Should serialize nested collections and tuples larger than 4096 bytes", () => {
    const largeBytes = new Uint8Array(5000).fill(0xab);
    const nestedBytes = SColl(SColl(SByte), [largeBytes]);
    const nestedBytesHex = nestedBytes.toHex();
    expect(SConstant.from(nestedBytesHex).data).to.be.deep.equal([largeBytes]);
    expect(SConstant.from(nestedBytesHex).toHex()).to.be.equal(nestedBytesHex);

    const largeInts = Array.from({ length: 5000 }, (_, i) => i);
    const nestedIntsHex = SColl(SColl(SInt), [largeInts]).toHex();
    expect(SConstant.from(nestedIntsHex).data).to.be.deep.equal([largeInts]);

    const firstBytes = new Uint8Array(3000).fill(1);
    const secondBytes = new Uint8Array(3000).fill(2);
    const largePair = STuple(SColl(SByte, firstBytes), SColl(SByte, secondBytes));
    const largePairHex = largePair.toHex();
    expect(SConstant.from(largePairHex).data).to.be.deep.equal([firstBytes, secondBytes]);

    const firstInts = Array.from({ length: 3000 }, () => 1);
    const secondInts = Array.from({ length: 3000 }, () => 2);
    const largeIntTuple = STuple(SColl(SInt, firstInts), SColl(SInt, secondInts));
    const largeIntTupleHex = largeIntTuple.toHex();
    expect(SConstant.from(largeIntTupleHex).data).to.be.deep.equal([firstInts, secondInts]);

    const collOfPairsType = new SCollType(
      new STupleType([new SCollType(descriptors.byte), descriptors.int])
    );
    const collOfPairs = new SConstant(collOfPairsType, [[largeBytes, 42]]);
    const collOfPairsHex = collOfPairs.toHex();
    expect(SConstant.from(collOfPairsHex).data).to.be.deep.equal([[largeBytes, 42]]);
  });
});

describe("stypeof", () => {
  it("Should return the type of a valid constant", () => {
    expect(stypeof(SBool(true).bytes)).to.be.instanceOf(SBool);
    expect(stypeof(SByte(1).bytes)).to.be.instanceOf(SByte);
    expect(stypeof(SShort(1).bytes)).to.be.instanceOf(SShort);
    expect(stypeof(SInt(1).bytes)).to.be.instanceOf(SInt);
    expect(stypeof(SLong(1n).bytes)).to.be.instanceOf(SLong);
    expect(stypeof(SBigInt(1n).bytes)).to.be.instanceOf(SBigInt);
    expect(stypeof(SGroupElement(hex.decode("deadbeef")).bytes)).to.be.instanceOf(SGroupElement);
    expect(stypeof(SSigmaProp(SGroupElement("deadbeef")).bytes)).to.be.instanceOf(SSigmaProp);
    expect(stypeof(SColl(SByte, [1, 2, 3]).bytes)).to.be.instanceOf(SColl);
    expect(stypeof(STuple(SByte(1), SByte(2)).bytes)).to.be.instanceOf(STupleType);
    expect(stypeof(SUnit().bytes)).to.be.instanceOf(SUnit);
  });

  it("Should return SUnit for empty bytes", () => {
    expect(stypeof(Uint8Array.from([]))).to.be.equal(undefined);
    expect(stypeof(undefined)).to.be.equal(undefined);
    expect(stypeof("deadbeef")).to.be.equal(undefined);
  });
});

describe("bytes memoization", () => {
  it("Should memoize bytes", () => {
    vitest.spyOn(SConstant.prototype, "serialize");
    const sconst = SInt(1);

    const bytes1 = sconst.bytes; // memoize
    const bytes2 = sconst.bytes; // should return from cache
    expect(bytes1).to.be.deep.equal(bytes2);
    expect(SConstant.prototype.serialize).toHaveBeenCalledTimes(1);

    const bytes3 = sconst.toBytes(); // should call serialize again and memoize
    const bytes4 = sconst.bytes; // should return from cache
    expect(bytes3).to.be.deep.equal(bytes4);
    expect(SConstant.prototype.serialize).toHaveBeenCalledTimes(2);
  });

  it("should save right bytes when reading from a SigmaByteReader", () => {
    const reader = new SigmaByteReader(
      new SigmaByteWriter(1000)
        .writeBytes(SBigInt(100n).serialize())
        .writeBytes(SBool(true).serialize())
        .toBytes()
    );

    const bigint = SConstant.from(reader);
    expect(bigint.data).to.be.equal(100n);
    expect(bigint.bytes).to.be.deep.equal(SBigInt(100n).serialize());

    const bool = SConstant.from(reader);
    expect(bool.data).to.be.equal(true);
    expect(bool.bytes).to.be.deep.equal(SBool(true).serialize());
  });
});

describe("Safe decoding", () => {
  const validVectors = [
    { hex: "40050002", data: [0, 1n], type: "(SInt, SLong)" },
    { hex: "0101", data: true, type: "SBool" }
  ];

  test.each(validVectors)("Should decode valid bytes", (tv) => {
    let c: SConstant | undefined;
    expect(() => {
      c = decode(tv.hex);
    }).not.to.throw();

    expect(c?.data).to.deep.equal(tv.data);
    expect(c?.type.toString()).to.be.equal(tv.type);
    expect(c?.toHex()).to.be.equal(tv.hex);
  });

  it("Should not throw but return undefined for invalid inputs", () => {
    expect(() => decode("deadbeef")).not.to.throw();
    expect(decode("deadbeef")).to.be.undefined;
    expect(decode(undefined)).to.be.undefined;
    expect(decode("")).to.be.undefined;
  });
});

describe("Typed decoding", () => {
  const pk = "02d481d399b808586e94dfd907439b2671999e1d7a97b1705d3363707930a6ec59";
  const pkBytes = hex.decode(pk);

  const vectors: {
    type: SConstructor<never>;
    name: string;
    constant: SConstant;
    data: unknown;
  }[] = [
    { type: SBool, name: "SBool", constant: SBool(true), data: true },
    { type: SByte, name: "SByte", constant: SByte(1), data: 1 },
    { type: SShort, name: "SShort", constant: SShort(1), data: 1 },
    { type: SInt, name: "SInt", constant: SInt(1), data: 1 },
    { type: SLong, name: "SLong", constant: SLong(1n), data: 1n },
    { type: SBigInt, name: "SBigInt", constant: SBigInt(1n), data: 1n },
    { type: SGroupElement, name: "SGroupElement", constant: SGroupElement(pk), data: pkBytes },
    {
      type: SSigmaProp,
      name: "SSigmaProp",
      constant: SSigmaProp(SGroupElement(pk)),
      data: pkBytes
    },
    { type: SColl(SInt), name: "SColl[SInt]", constant: SColl(SInt, [1, 2]), data: [1, 2] },
    { type: SColl(SLong), name: "SColl[SLong]", constant: SColl(SLong, [1n, 2n]), data: [1n, 2n] },
    {
      type: SColl(SBool),
      name: "SColl[SBool]",
      constant: SColl(SBool, [true, false]),
      data: [true, false]
    },
    {
      type: SColl(SByte),
      name: "SColl[SByte]",
      constant: SColl(SByte, "cafe"),
      data: hex.decode("cafe")
    },
    {
      type: SColl(SColl(SByte)),
      name: "SColl[SColl[SByte]]",
      constant: SColl(SColl(SByte), ["cafe", "beef"]),
      data: [hex.decode("cafe"), hex.decode("beef")]
    },
    {
      type: SPairCtor(SInt, SLong),
      name: "(SInt, SLong)",
      constant: SPairCtor(SInt(1), SLong(2n)),
      data: [1, 2n]
    },
    {
      type: SPairCtor(SInt, SColl(SByte)),
      name: "(SInt, SColl[SByte])",
      constant: SPairCtor(SInt(1), SColl(SByte, "cafe")),
      data: [1, hex.decode("cafe")]
    }
  ];

  test.each(vectors)("Should match only $name", ({ type, name, constant, data }) => {
    expect(constant.type.toString()).to.be.equal(name);
    expect(decodeAs(constant.toHex(), type)).to.be.deep.equal(data);
    expect(decodeAs(constant.bytes, type)).to.be.deep.equal(data);

    for (const other of vectors) {
      if (other.name === name) continue;
      expect(decodeAs(other.constant.toHex(), type), `${other.name} as ${name}`).to.be.undefined;
    }
  });

  it("Should decode sigma propositions other than ProveDlog to their raw bytes", () => {
    const sigma = `9602cd${pk}cd${pk}`; // two public keys joined with `&&`
    expect(decodeAs(`08${sigma}`, SSigmaProp)).to.be.deep.equal(hex.decode(sigma));
  });

  it("Should not confuse falsy data with a failure", () => {
    expect(decodeAs(SInt(0).toHex(), SInt)).to.be.equal(0);
    expect(decodeAs(SLong(0n).toHex(), SLong)).to.be.equal(0n);
    expect(decodeAs(SBool(false).toHex(), SBool)).to.be.equal(false);
  });

  it("Should return undefined for nested type mismatches", () => {
    expect(decodeAs(SColl(SInt, [1]).toHex(), SColl(SLong))).to.be.undefined;
    expect(decodeAs(SColl(SColl(SInt), [[1]]).toHex(), SColl(SColl(SLong)))).to.be.undefined;
    expect(decodeAs(SPairCtor(SLong(1n), SInt(1)).toHex(), SPairCtor(SInt, SLong))).to.be.undefined;
    expect(decodeAs(STuple(SInt(1), SLong(1n), SInt(1)).toHex(), SPairCtor(SInt, SLong))).to.be
      .undefined;
  });

  it("Should match empty collections by element type", () => {
    const empty = SColl(SLong, []).toHex();
    expect(decodeAs(empty, SColl(SLong))).to.be.deep.equal([]);
    expect(decodeAs(empty, SColl(SInt))).to.be.undefined;
  });

  it("Should not confuse a type variable with the type it is named after", () => {
    // empty Coll of a 1-item tuple, whose item is a type variable named "SInt, SLong"
    const name = hex.encode(new TextEncoder().encode("SInt, SLong"));
    const spoofed = `0c6001670b${name}00`;

    expect(decode(spoofed)?.type.toString()).to.be.equal("SColl[(SInt, SLong)]");
    expect(decodeAs(spoofed, SColl(SPairCtor(SInt, SLong)))).to.be.undefined;
  });

  it("Should return undefined for missing or invalid input", () => {
    expect(decodeAs(undefined, SLong)).to.be.undefined;
    expect(decodeAs("", SLong)).to.be.undefined;
    expect(decodeAs("not hex", SLong)).to.be.undefined;
    expect(decodeAs("deadbeef", SLong)).to.be.undefined;
  });

  test.each(vectors)("Should reject a truncated $name", ({ type, constant }) => {
    const bytes = constant.serialize();
    for (let length = 0; length < bytes.length; length++) {
      const truncated = bytes.slice(0, length);
      expect(decodeAs(truncated, type), `${length} bytes`).to.be.undefined;
      expect(decode(truncated), `${length} bytes`).to.be.undefined;
      expect(() => SConstant.from(truncated), `${length} bytes`).to.throw();
    }
  });

  it("Should return undefined if the expected type is not a type constructor", () => {
    const long = SLong(1n).toHex();

    expect(decodeAs(long, SLong() as never)).to.be.undefined;
    expect(decodeAs(long, 0 as never)).to.be.undefined;
    expect(decodeAs(long, undefined as never)).to.be.undefined;
    expect(decodeAs(SUnit().toHex(), SUnit as never)).to.be.undefined;
  });
});

describe("Untyped decoding", () => {
  it("Should be safe to use as a callback", () => {
    const values = [SInt(1).toHex(), SLong(2n).toHex(), "deadbeef", SBool(true).toHex()];
    expect(values.map(decode).map((c) => c?.data)).to.be.deep.equal([1, 2n, undefined, true]);
  });
});

describe("Data only decoding", () => {
  it("Should decode only data", () => {
    expect(parse("40050002")).to.deep.equal([0, 1n]);
    expect(parse("0101")).to.deep.equal(true);
    expect(parse("0101"), "safe").to.deep.equal(true);
  });

  it("Should throw with invalid bytes in 'strict' parsing mode", () => {
    expect(() => parse("deadbeef")).to.throw();
    expect(() => parse("deadbeef", "strict")).to.throw();
    expect(() => parse("", "strict")).to.throw();
    expect(() => parse(undefined as unknown as string, "strict")).to.throw();
  });

  it("Should return undefined with invalid bytes in 'safe' parsing mode", () => {
    expect(() => parse("deadbeef", "safe")).not.to.throw();
    expect(parse("deadbeef", "safe")).to.be.undefined;
    expect(parse("", "safe")).to.be.undefined;
    expect(parse(undefined as unknown as string, "safe")).to.be.undefined;
  });
});

describe("Not implemented types", () => {
  it("Should fail while trying to serialize a not implemented type", () => {
    const unimplementedType = {
      code: 0x66, // SString type code
      embeddable: false,
      coerce: (val: unknown) => val
    } as unknown as SGroupElementType;

    expect(() => new SConstant(unimplementedType, "").bytes).to.throw(
      "Serialization error: type not implemented."
    );

    // not implemented SSigmaProp expression
    expect(() => SSigmaProp(new SConstant(unimplementedType, Uint8Array.from([0]))).bytes).to.throw(
      "Serialization error: SigmaProp operation not implemented."
    );

    expect(() => {
      dataSerializer.serialize(undefined, SSigmaProp(), new SigmaByteWriter(1));
    }).to.throw("Serialization error: SigmaProp operation not implemented.");

    // not implemented SSigmaProp expression
    expect(() => {
      dataSerializer.serialize("", unimplementedType, new SigmaByteWriter(1));
    }).to.throw("Serialization error: '0x66' type not implemented.");
  });

  it("Should fail when trying to deserialize a not implemented type", () => {
    const unimplementedType = { code: 0x66, embeddable: false } as unknown as SGroupElementType;
    expect(() =>
      dataSerializer.deserialize(unimplementedType, new SigmaByteReader(Uint8Array.from([0])))
    ).to.throw("Parsing error: '0x66' type not implemented.");
  });

  it("Should fail when trying to deserialize empty bytes", () => {
    expect(() => SConstant.from("")).to.throw("Empty constant bytes.");
    expect(() => SConstant.from(Uint8Array.from([]))).to.throw("Empty constant bytes.");
  });

  it("Should fail when trying to deserialize a not implemented type", () => {
    expect(() => SConstant.from("deadbeef")).to.throw();
  });
});

describe("SBox serialization", () => {
  test.each(sBoxVectors)("SBox serialization bytes", (tv) => {
    const sconst = SBox(tv.value);
    expect(sconst.toHex()).to.be.equal(tv.hex);
    expect(sconst.type.toString()).to.be.equal("SBox");
  });

  test.each(sBoxVectors)("SBox roundtrip", (tv) => {
    expect(SBox(SConstant.from<Box>(tv.hex).data).toHex()).to.be.equal(tv.hex);
  });

  it("Should not embed SBox", () => {
    // @ts-expect-error SBox is not compatible with SColl
    expect(() => SColl(SBox, [sBoxVectors[0].value])).toThrow();
    // @ts-expect-error SBox is not compatible with SPair
    expect(() => SPair(SBox(sBoxVectors[0].value), SBox(sBoxVectors[1]))).toThrow();
  });
});

describe("Tuple serialization", () => {
  it.each(tupleTestVectors)("Should road-trip $name", (tv) => {
    expect(tv.sconst.toHex()).to.be.equal(tv.hex);
    expect(tv.sconst.type.toString()).to.be.equal(tv.name);
    expect(SConstant.from(tv.hex).data).to.be.deep.equal(tv.value);
  });

  it("Should road trip", () => {
    // quadruple
    expect(
      SConstant.from(
        STuple(SColl(SBool, [true, false, true]), SBigInt(10n), SBool(false), SShort(2)).toHex()
      ).data
    ).to.be.deep.equal([[true, false, true], 10n, false, 2]);

    // generic tuple with 4+ items
    expect(
      SConstant.from(
        STuple(SBool(false), SBigInt(10n), SBool(false), SShort(2), SLong(1232n)).toHex()
      ).data
    ).to.be.deep.equal([false, 10n, false, 2, 1232n]);
    expect(
      SConstant.from(STuple(SInt(1), SInt(2), SInt(3), SInt(2), SInt(4), SInt(5), SInt(6)).toHex())
        .data
    ).to.be.deep.equal([1, 2, 3, 2, 4, 5, 6]);
  });

  it("Should fail with tuples with items out of the 2 - 255 range", () => {
    expect(() => STuple(SInt(1)).toHex()).to.throw(
      "Invalid type: tuples must have between 2 and 255 items."
    );

    const _256Items = STuple(...Array.from({ length: 256 }, (_, i) => SShort(i)));
    expect(() => _256Items.toHex()).to.throw(
      "Invalid type: tuples must have between 2 and 255 items."
    );

    // 128-element generic tuple must encode length as 1 UByte (0x80), not 2-byte VLQ
    const _128Items = STuple(...Array.from({ length: 128 }, (_, i) => SByte(i % 127)));
    const _128Hex = _128Items.toHex();
    expect(_128Hex.startsWith("6080")).toBe(true);
    expect(SConstant.from(_128Hex).data).toEqual(Array.from({ length: 128 }, (_, i) => i % 127));

    // SigmaState accepts generic tuples with declared length < 2 on decode, but not on encode
    const _1Item = SConstant.from("60010402");
    expect(_1Item.type.toString()).toBe("(SInt)");
    expect(_1Item.data).toEqual([1]);
  });

  it("Should deserialize nested collection of non-primitive elements (type code 0x18)", () => {
    // 0x18 (nestedColl with embdCode=0) + 0x58 (symmetricPair of Int: (Int, Int)) + length 1 + length 1 + (1, 2)
    const constant = SConstant.from("185801010204");
    expect(constant.type.toString()).toBe("SColl[SColl[(SInt, SInt)]]");
    expect(constant.data).toEqual([[[1, 2]]]);
  });
});

describe("Positive fuzzy tests", () => {
  test("SByte fuzzing", () => {
    fc.assert(
      fc.property(fc.integer({ min: MIN_I8, max: MAX_I8 }), (val) => {
        const serialized = SByte(val).toHex();
        expect(serialized).to.be.equal(Value$.ofByte(val).toHex()); // ensure compatibility with sigmastate-js
        expect(SConstant.from(serialized).data).to.be.equal(val);
      })
    );
  });

  test("SShort fuzzing", () => {
    fc.assert(
      fc.property(fc.integer({ min: MIN_I16, max: MAX_I16 }), (val) => {
        const serialized = SShort(val).toHex();
        expect(serialized).to.be.equal(Value$.ofShort(val).toHex()); // ensure compatibility with sigmastate-js
        expect(SConstant.from(serialized).data).to.be.equal(val);
      })
    );
  });

  test("SInt fuzzing", () => {
    fc.assert(
      fc.property(fc.integer({ min: MIN_I32, max: MAX_I32 }), (val) => {
        const serialized = SInt(val).toHex();
        expect(serialized).to.be.equal(Value$.ofInt(val).toHex()); // ensure compatibility with sigmastate-js
        expect(SConstant.from(serialized).data).to.be.equal(val);
      })
    );
  });

  test("SLong fuzzing", () => {
    fc.assert(
      fc.property(fc.bigInt({ min: MIN_I64, max: MAX_I64 }), (val) => {
        const serialized = SLong(val).toHex();
        expect(serialized).to.be.equal(Value$.ofLong(val).toHex()); // ensure compatibility with sigmastate-js
        expect(SConstant.from(serialized).data).to.be.equal(val);
      })
    );
  });

  test("SBigInt fuzzing", () => {
    fc.assert(
      fc.property(fc.bigInt({ min: MIN_I256, max: MAX_I256 }), (val) => {
        const serialized = SBigInt(val).toHex();
        expect(serialized).to.be.equal(Value$.ofBigInt(val).toHex()); // ensure compatibility with sigmastate-js
        expect(SConstant.from(serialized).data).to.be.equal(val);
      })
    );
  });
});
