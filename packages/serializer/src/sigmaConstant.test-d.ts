import { describe, expectTypeOf, it } from "vitest";
import { type SConstant, decode, decodeAs } from "./sigmaConstant";
import {
  type SBigIntType,
  SBigInt,
  SBool,
  SBox,
  SByte,
  type SByteType,
  SColl,
  type SCollType,
  type SConstructor,
  SGroupElement,
  SInt,
  type SIntType,
  SLong,
  type SLongType,
  SPair,
  SShort,
  SSigmaProp,
  type STupleType,
  type SType
} from "./types";

const value = "" as string | undefined;

describe("decodeAs() types", () => {
  it("Should infer the decoded data from the expected type", () => {
    expectTypeOf(decodeAs(value, SByte)?.data).toEqualTypeOf<number | undefined>();
    expectTypeOf(decodeAs(value, SShort)?.data).toEqualTypeOf<number | undefined>();
    expectTypeOf(decodeAs(value, SInt)?.data).toEqualTypeOf<number | undefined>();
    expectTypeOf(decodeAs(value, SLong)?.data).toEqualTypeOf<bigint | undefined>();
    expectTypeOf(decodeAs(value, SBigInt)?.data).toEqualTypeOf<bigint | undefined>();
    expectTypeOf(decodeAs(value, SBool)?.data).toEqualTypeOf<boolean | undefined>();
    expectTypeOf(decodeAs(value, SGroupElement)?.data).toEqualTypeOf<Uint8Array | undefined>();
    expectTypeOf(decodeAs(value, SSigmaProp)?.data).toEqualTypeOf<Uint8Array | undefined>();
  });

  it("Should infer the decoded data from nested types", () => {
    expectTypeOf(decodeAs(value, SColl(SLong))?.data).toEqualTypeOf<bigint[] | undefined>();
    expectTypeOf(decodeAs(value, SColl(SBool))?.data).toEqualTypeOf<boolean[] | undefined>();
    expectTypeOf(decodeAs(value, SColl(SByte))?.data).toEqualTypeOf<Uint8Array | undefined>();
    expectTypeOf(decodeAs(value, SColl(SSigmaProp))?.data).toEqualTypeOf<
      Uint8Array[] | undefined
    >();
    expectTypeOf(decodeAs(value, SColl(SColl(SByte)))?.data).toEqualTypeOf<
      Uint8Array[] | undefined
    >();
    expectTypeOf(decodeAs(value, SColl(SColl(SColl(SByte))))?.data).toEqualTypeOf<
      Uint8Array[][] | undefined
    >();
    expectTypeOf(decodeAs(value, SPair(SInt, SLong))?.data).toEqualTypeOf<
      [number, bigint] | undefined
    >();
    expectTypeOf(decodeAs(value, SPair(SInt, SColl(SByte)))?.data).toEqualTypeOf<
      [number, Uint8Array] | undefined
    >();
    expectTypeOf(decodeAs(value, SColl(SPair(SColl(SByte), SLong)))?.data).toEqualTypeOf<
      [Uint8Array, bigint][] | undefined
    >();
  });

  it("Should infer the constant type", () => {
    expectTypeOf(decodeAs(value, SBigInt)).toEqualTypeOf<
      SConstant<bigint, SBigIntType> | undefined
    >();
    expectTypeOf(decodeAs(value, SColl(SByte))).toEqualTypeOf<
      SConstant<Uint8Array, SCollType<SByteType>> | undefined
    >();
    expectTypeOf(decodeAs(value, SPair(SInt, SLong))).toEqualTypeOf<
      SConstant<[number, bigint], STupleType<[SIntType, SLongType]>> | undefined
    >();
  });

  it("Should not guess the data when the constructor doesn't carry it", () => {
    const byte: SConstructor<number, SByteType> = SByte;
    expectTypeOf(decodeAs(value, byte)?.data).toEqualTypeOf<unknown>();
    expectTypeOf(decodeAs(value, SColl(byte))?.data).toEqualTypeOf<unknown>();
  });

  it("Should only accept type constructors", () => {
    // @ts-expect-error type instances are not constructors
    decodeAs(value, SLong());
    // @ts-expect-error SBox always returns a constant
    decodeAs(value, SBox);
    // @ts-expect-error not a constructor
    decodeAs(value, 1);
  });

  it("Should preserve untyped and explicitly typed calls", () => {
    expectTypeOf(decode(value)).toEqualTypeOf<SConstant<unknown, SType> | undefined>();
    expectTypeOf(decode()).toEqualTypeOf<SConstant<unknown, SType> | undefined>();
    expectTypeOf(decode<bigint>(value)).toEqualTypeOf<SConstant<bigint, SType> | undefined>();
    expectTypeOf(decode<bigint, SLongType>(value)).toEqualTypeOf<
      SConstant<bigint, SLongType> | undefined
    >();
    expectTypeOf([""].map(decode)).toEqualTypeOf<(SConstant<unknown, SType> | undefined)[]>();
  });

  it("Should preserve explicit type arguments of the constructors", () => {
    expectTypeOf(SColl<number, SIntType>(SInt)).toExtend<SConstructor<number[], SIntType>>();
    expectTypeOf(SPair<number, number, SIntType, SIntType>(SInt, SInt)).toExtend<
      SConstructor<[number, number]>
    >();
  });
});
