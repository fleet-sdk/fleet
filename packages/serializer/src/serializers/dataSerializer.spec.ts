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
import { typeSerializer } from "./typeSerializer";

const EMPTY = "00"; // VLQ length 0: no element bytes are read

const parse = (type: unknown, bytes: string): unknown =>
  dataSerializer.deserialize(type as never, new SigmaByteReader(hex.decode(bytes)));

function parseConstant(bytes: string): unknown {
  const reader = new SigmaByteReader(hex.decode(bytes));
  const type = typeSerializer.deserialize(reader);
  return dataSerializer.deserialize(type, reader);
}

function expectPlainRejection(fn: () => unknown): void {
  try {
    fn();
  } catch (thrown: unknown) {
    expect(thrown).toBeInstanceOf(Error);
    expect((thrown as Error).constructor).toBe(Error);
    expect((thrown as Error).message).toMatch(/Parsing error: Coll element type/);
    return;
  }
  expect.unreachable("expected a rejection");
}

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

  // hexless reading: Coll[Coll[(Int, Int, T)]]
  // type bytes [0,8) = 0c0c480404670154; rest = 00
  // fleet verdict: REJECT "Parsing error: Coll element type 'SColl[(SInt, SInt, T)]' is not resolvable.", cursor 9
  it("rejects Coll[Coll[(Int, Int, T)]] (nested non-pair tuple with a typevar)", () => {
    expectPlainRejection(() => parseConstant("0c0c48040467015400"));
  });

  // hexless reading: Coll[() => Int]
  // type bytes [0,5) = 0c70000400; rest = 00
  // fleet verdict: REJECT "Parsing error: Coll element type '() => SInt' is not resolvable.", cursor 6
  it("rejects Coll[() => Int] (0-arg function)", () => {
    expectPlainRejection(() => parseConstant("0c7000040000"));
  });

  // hexless reading: Coll[[T](Int) => Int]
  // type bytes [0,9) = 0c7001040401670154; rest = 00
  // fleet verdict: REJECT "Parsing error: Coll element type '(SInt) => SInt' is not resolvable.", cursor 10
  it("rejects Coll[[T](Int) => Int] (type-parameterized function)", () => {
    expectPlainRejection(() => parseConstant("0c700104040167015400"));
  });

  // hexless reading: Coll[(Int) => T]
  // type bytes [0,8) = 0c70010467015400; rest = 00
  // fleet verdict: REJECT "Parsing error: Coll element type '(SInt) => T' is not resolvable.", cursor 9
  it("rejects Coll[(Int) => T] (typevar function range)", () => {
    expectPlainRejection(() => parseConstant("0c7001046701540000"));
  });

  // hexless reading: Coll[(T)]
  // type bytes [0,6) = 0c6001670154; rest = 00
  // fleet verdict: ACCEPT [], typeEnd 6, cursor 7
  it("accepts Coll[(T)] (arity-1 tuple item)", () => {
    expect(parseConstant("0c600167015400")).toEqual([]);
  });

  // hexless reading: Coll[(Int, Int, Coll[T])]
  // type bytes [0,8) = 0c4804040c670154; rest = 00
  // fleet verdict: ACCEPT [], typeEnd 8, cursor 9
  it("accepts Coll[(Int, Int, Coll[T])] at len 0", () => {
    expect(parseConstant("0c4804040c67015400")).toEqual([]);
  });

  // hexless reading: Coll[(Int, Int, Coll[T])]
  // type bytes [0,8) = 0c4804040c670154; rest [8,12) = 01020200
  // fleet verdict: REJECT "Parsing error: Coll element type 'T' is not resolvable.", cursor 12
  it("rejects Coll[(Int, Int, Coll[T])] at len 1", () => {
    expectPlainRejection(() => parseConstant("0c4804040c67015401020200"));
  });

  // hexless reading: Coll[Option[T]]
  // type bytes [0,5) = 0c24670154; rest [5,7) = 0100
  // fleet verdict: REJECT "Parsing error: Coll element type 'SOption[T]' is not resolvable.", cursor at throw = 6
  it("rejects Coll[Option[T]] at len 1 before reading element bytes", () => {
    const reader = new SigmaByteReader(hex.decode("0c246701540100"));
    const type = typeSerializer.deserialize(reader);
    expect(reader.cursor).toBe(5);
    expectPlainRejection(() => dataSerializer.deserialize(type, reader));
    expect(reader.cursor).toBe(6);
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
