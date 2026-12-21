import { hex } from "@fleet-sdk/crypto";
import { describe, expect, it } from "vitest";
import { SigmaByteReader, SigmaByteWriter } from "../coders";
import {
  SBoolType,
  SByteType,
  SCollType,
  SFuncType,
  SIntType,
  SOptionType,
  STupleType,
  type SType,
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

describe("dataSerializer: resolvable memoization", () => {
  it("does not re-walk the item type for every nested collection instance", () => {
    const t38 = new STupleType(new Array(38).fill(new SIntType()));
    const t50 = new STupleType(new Array(50).fill(t38));
    const c2 = new SCollType(t50);
    const c1 = new SCollType(c2);
    const root = new SCollType(c1);
    const n = 10000;
    const writer = new SigmaByteWriter(n + 8);
    writer.writeUInt(n);
    for (let i = 0; i < n; i++) writer.write(0x00);
    const reader = new SigmaByteReader(writer.toBytes());

    const start = Date.now();
    const result = dataSerializer.deserialize(root, reader);
    const elapsed = Date.now() - start;

    const elements = result as unknown[];
    expect(elements).toHaveLength(n);
    expect(elements[0]).toEqual([]);
    expect(elapsed).toBeLessThan(500);
  }, 15_000);

  it("re-evaluates the resolvable verdict after the item type mutates between calls", () => {
    const tuple = new STupleType<SType[]>([new SIntType(), new SIntType()]);
    const coll = new SCollType(new SCollType(tuple));

    expect(parse(coll, EMPTY)).toEqual([]);
    tuple.elementsType[1] = new STypeVarType("T");
    expect(() => parse(coll, EMPTY)).toThrowError(/Parsing error: Coll element type/);

    // The rejection must throw a plain Error, not a subclass carrying the same message
    let thrown: unknown;
    try {
      parse(coll, EMPTY);
    } catch (err) {
      thrown = err;
    }
    expect(thrown).toBeInstanceOf(Error);
    expect((thrown as Error).constructor).toBe(Error);
  });
});
