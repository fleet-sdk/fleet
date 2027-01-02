import { describe, expectTypeOf, it } from "vitest";
import { type SConstant, decode, decodeAs } from "./sigmaConstant";
import {
  SBigInt,
  SBool,
  SBox,
  SByte,
  type SByteType,
  SColl,
  type SConstructor,
  SGroupElement,
  SInt,
  type SIntType,
  SLong,
  type SLongType,
  SPair,
  SShort,
  SSigmaProp,
  type SType
} from "./types";

const value = "" as string | undefined;

describe("decodeAs() types", () => {
  it("Should infer the decoded data from the expected type", () => {
    expectTypeOf(decodeAs(value, SByte)).toEqualTypeOf<number | undefined>();
    expectTypeOf(decodeAs(value, SShort)).toEqualTypeOf<number | undefined>();
    expectTypeOf(decodeAs(value, SInt)).toEqualTypeOf<number | undefined>();
    expectTypeOf(decodeAs(value, SLong)).toEqualTypeOf<bigint | undefined>();
    expectTypeOf(decodeAs(value, SBigInt)).toEqualTypeOf<bigint | undefined>();
    expectTypeOf(decodeAs(value, SBool)).toEqualTypeOf<boolean | undefined>();
    expectTypeOf(decodeAs(value, SGroupElement)).toEqualTypeOf<Uint8Array | undefined>();
    expectTypeOf(decodeAs(value, SSigmaProp)).toEqualTypeOf<Uint8Array | undefined>();
  });

  it("Should infer the decoded data from nested types", () => {
    expectTypeOf(decodeAs(value, SColl(SLong))).toEqualTypeOf<bigint[] | undefined>();
    expectTypeOf(decodeAs(value, SColl(SBool))).toEqualTypeOf<boolean[] | undefined>();
    expectTypeOf(decodeAs(value, SColl(SByte))).toEqualTypeOf<Uint8Array | undefined>();
    expectTypeOf(decodeAs(value, SColl(SSigmaProp))).toEqualTypeOf<Uint8Array[] | undefined>();
    expectTypeOf(decodeAs(value, SColl(SColl(SByte)))).toEqualTypeOf<Uint8Array[] | undefined>();
    expectTypeOf(decodeAs(value, SColl(SColl(SColl(SByte))))).toEqualTypeOf<
      Uint8Array[][] | undefined
    >();
    expectTypeOf(decodeAs(value, SPair(SInt, SLong))).toEqualTypeOf<[number, bigint] | undefined>();
    expectTypeOf(decodeAs(value, SPair(SInt, SColl(SByte)))).toEqualTypeOf<
      [number, Uint8Array] | undefined
    >();
    expectTypeOf(decodeAs(value, SColl(SPair(SColl(SByte), SLong)))).toEqualTypeOf<
      [Uint8Array, bigint][] | undefined
    >();
  });

  it("Should not guess the data when the constructor doesn't carry it", () => {
    const byte: SConstructor<number, SByteType> = SByte;
    expectTypeOf(decodeAs(value, byte)).toEqualTypeOf<unknown>();
    expectTypeOf(decodeAs(value, SColl(byte))).toEqualTypeOf<unknown>();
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
