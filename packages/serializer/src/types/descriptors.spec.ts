import { describe, expect, it } from "vitest";
import {
  SBigInt,
  SBool,
  SByte,
  SGroupElement,
  SInt,
  SLong,
  SShort,
  SSigmaProp
} from "./constructors";
import { descriptors, getPrimitiveType, isSameType } from "./descriptors";
import { SCollType, SFuncType, SOptionType, STupleType, STypeVarType } from "./generics";

describe("Primitive type object fetching", () => {
  it("Should return correct types", () => {
    expect(getPrimitiveType(0x01)).to.be.instanceOf(SBool);
    expect(getPrimitiveType(0x02)).to.be.instanceOf(SByte);
    expect(getPrimitiveType(0x03)).to.be.instanceOf(SShort);
    expect(getPrimitiveType(0x04)).to.be.instanceOf(SInt);
    expect(getPrimitiveType(0x05)).to.be.instanceOf(SLong);
    expect(getPrimitiveType(0x06)).to.be.instanceOf(SBigInt);
    expect(getPrimitiveType(0x07)).to.be.instanceOf(SGroupElement);
    expect(getPrimitiveType(0x08)).to.be.instanceOf(SSigmaProp);
  });

  it("Should throw if type code is not a primitive", () => {
    expect(() => getPrimitiveType(0xff)).to.throw();
  });
});

describe("isSameType", () => {
  const { int, long } = descriptors;
  const tv = (name: string) => new STypeVarType(name);

  it("compares primitives, type variables, collections, options, tuples, and functions structurally", () => {
    expect(isSameType(int, int)).toBe(true);
    expect(isSameType(int, long)).toBe(false);
    expect(isSameType(int, tv("SInt"))).toBe(false);
    expect(isSameType(tv("T"), tv("T"))).toBe(true);
    expect(isSameType(tv("T"), tv("U"))).toBe(false);

    expect(isSameType(new SCollType(int), new SCollType(int))).toBe(true);
    expect(isSameType(new SCollType(int), new SCollType(long))).toBe(false);

    expect(isSameType(new SOptionType(int), new SOptionType(int))).toBe(true);
    expect(isSameType(new SOptionType(int), new SOptionType(tv("SInt")))).toBe(false);

    expect(isSameType(new STupleType([int, long]), new STupleType([int, long]))).toBe(true);
    expect(isSameType(new STupleType([int, long]), new STupleType([int]))).toBe(false);
    expect(isSameType(new STupleType([int, long]), new STupleType([int, int]))).toBe(false);

    expect(
      isSameType(new SFuncType([int], tv("T"), [tv("T")]), new SFuncType([int], tv("T"), [tv("T")]))
    ).toBe(true);
    expect(isSameType(new SFuncType([int], int), new SFuncType([int, int], int))).toBe(false);
    expect(isSameType(new SFuncType([int], int), new SFuncType([long], int))).toBe(false);
    expect(isSameType(new SFuncType([int], int), new SFuncType([int], long))).toBe(false);
    expect(isSameType(new SFuncType([int], int, [tv("T")]), new SFuncType([int], int))).toBe(false);
    expect(
      isSameType(new SFuncType([int], int, [tv("T")]), new SFuncType([int], int, [tv("U")]))
    ).toBe(false);
  });
});
