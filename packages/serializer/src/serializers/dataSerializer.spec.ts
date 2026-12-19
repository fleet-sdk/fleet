import { hex } from "@fleet-sdk/crypto";
import { describe, expect, it } from "vitest";
import { SigmaByteReader } from "../coders";
import {
  SBoolType,
  SByteType,
  SCollType,
  SFuncType,
  SIntType,
  SOptionType,
  STupleType,
  STypeVarType
} from "../types";
import { dataSerializer } from "./dataSerializer";

const EMPTY = "00"; // VLQ length 0: no element bytes are read

const parse = (type: unknown, bytes: string): unknown =>
  dataSerializer.deserialize(type as never, new SigmaByteReader(hex.decode(bytes)));

describe("dataSerializer: Coll item-type resolution", () => {
  it("rejects Coll[STypeVarType]", () => {
    expect(() => parse(new SCollType(new STypeVarType("T")), EMPTY)).toThrowError(
      /Parsing error: Coll element type/
    );
  });

  it("rejects Coll[Coll[STypeVarType]]", () => {
    expect(() => parse(new SCollType(new SCollType(new STypeVarType("T"))), EMPTY)).toThrowError(
      /Parsing error: Coll element type/
    );
  });

  it("rejects Coll[SOption[STypeVarType]]", () => {
    expect(() => parse(new SCollType(new SOptionType(new STypeVarType("T"))), EMPTY)).toThrowError(
      /Parsing error: Coll element type/
    );
  });

  it("rejects Coll[(STypeVarType, SIntType)]", () => {
    expect(() =>
      parse(new SCollType(new STupleType([new STypeVarType("T"), new SIntType()])), EMPTY)
    ).toThrowError(/Parsing error: Coll element type/);
  });

  it("rejects Coll[(SIntType, STypeVarType)]", () => {
    expect(() =>
      parse(new SCollType(new STupleType([new SIntType(), new STypeVarType("T")])), EMPTY)
    ).toThrowError(/Parsing error: Coll element type/);
  });

  it("rejects Coll[multi-arg SFuncType]", () => {
    expect(() =>
      parse(new SCollType(new SFuncType([new SIntType(), new SIntType()], new SIntType())), EMPTY)
    ).toThrowError(/Parsing error: Coll element type/);
  });

  it("rejects Coll[SFuncType with typevar arg]", () => {
    expect(() =>
      parse(new SCollType(new SFuncType([new STypeVarType("T")], new SIntType())), EMPTY)
    ).toThrowError(/Parsing error: Coll element type/);
  });

  it("accepts Coll[SIntType]", () => {
    expect(parse(new SCollType(new SIntType()), EMPTY)).toEqual([]);
  });

  it("accepts Coll[Coll[SIntType]]", () => {
    expect(parse(new SCollType(new SCollType(new SIntType())), EMPTY)).toEqual([]);
  });

  it("accepts Coll[SOption[SIntType]]", () => {
    expect(parse(new SCollType(new SOptionType(new SIntType())), EMPTY)).toEqual([]);
  });

  it("accepts Coll[(SIntType, SIntType)]", () => {
    expect(parse(new SCollType(new STupleType([new SIntType(), new SIntType()])), EMPTY)).toEqual(
      []
    );
  });

  it("accepts other-arity tuple Coll item (SANTA control #5 shape)", () => {
    expect(
      parse(
        new SCollType(new STupleType([new SIntType(), new SIntType(), new STypeVarType("T")])),
        EMPTY
      )
    ).toEqual([]);
  });

  it("accepts single-arg SFuncType Coll item", () => {
    expect(parse(new SCollType(new SFuncType([new SIntType()], new SIntType())), EMPTY)).toEqual(
      []
    );
  });

  it("keeps Coll[SByte] byte fast path", () => {
    expect(parse(new SCollType(new SByteType()), "020102")).toEqual(Uint8Array.from([0x01, 0x02]));
  });

  it("keeps Coll[SBool] bool fast path", () => {
    expect(parse(new SCollType(new SBoolType()), EMPTY)).toEqual([]);
  });
});
