import fc from "fast-check";
import { describe, expect, it, test } from "vitest";
import { SigmaByteReader } from "./sigmaByteReader";
import { SigmaByteWriter } from "./sigmaByteWriter";
import { estimateVLQSize, readBigVLQ, readVLQ, writeBigVLQ, writeVLQ } from "./vlq";

describe("VLQ encoding/decoding", () => {
  const testVectors = [
    { uint: 0, bytes: Uint8Array.from([0x00]) },
    { uint: 126, bytes: Uint8Array.from([0x7e]) },
    { uint: 127, bytes: Uint8Array.from([0x7f]) },
    { uint: 128, bytes: Uint8Array.from([0x80, 0x01]) },
    { uint: 129, bytes: Uint8Array.from([0x81, 0x01]) },
    { uint: 16383, bytes: Uint8Array.from([0xff, 0x7f]) },
    { uint: 16384, bytes: Uint8Array.from([0x80, 0x80, 0x01]) },
    { uint: 16385, bytes: Uint8Array.from([0x81, 0x80, 0x01]) },
    { uint: 2097151, bytes: Uint8Array.from([0xff, 0xff, 0x7f]) },
    { uint: 2097152, bytes: Uint8Array.from([0x80, 0x80, 0x80, 0x01]) },
    { uint: 268435455, bytes: Uint8Array.from([0xff, 0xff, 0xff, 0x7f]) },
    { uint: 268435456, bytes: Uint8Array.from([0x80, 0x80, 0x80, 0x80, 0x01]) },
    { uint: 2147483647, bytes: Uint8Array.from([0xff, 0xff, 0xff, 0xff, 0x07]) },
    { uint: 2147483648, bytes: Uint8Array.from([0x80, 0x80, 0x80, 0x80, 0x08]) },
    { uint: 4294967295, bytes: Uint8Array.from([0xff, 0xff, 0xff, 0xff, 0x0f]) }
  ];

  function toVLQBytes(value: number) {
    return writeVLQ(new SigmaByteWriter(5), value).toBytes();
  }

  test.each(testVectors)("Should encode", (tv) => {
    expect(toVLQBytes(tv.uint)).toEqual(tv.bytes);
  });

  it("Should fail trying to encode negative values", () => {
    expect(() => {
      toVLQBytes(-1);
    }).toThrow();
  });

  it("Should fail trying to encode values above the unsigned 32-bit range", () => {
    expect(() => {
      toVLQBytes(4294967296);
    }).toThrow(RangeError);
  });

  test.each(testVectors)("Should decode", (tv) => {
    expect(readVLQ(new SigmaByteReader(tv.bytes))).toEqual(tv.uint);
  });

  it("Should fail trying to decode values above the unsigned 32-bit range", () => {
    // 2^32, encoded as VLQ
    expect(() => {
      readVLQ(new SigmaByteReader(Uint8Array.from([0x80, 0x80, 0x80, 0x80, 0x10])));
    }).toThrow(RangeError);
  });

  it("Should fail trying to decode an empty Buffer", () => {
    expect(() => readVLQ(new SigmaByteReader(Uint8Array.from([])))).toThrow(RangeError);
  });

  it("Should estimate the byte size of numbers", () => {
    for (const tv of testVectors) {
      expect(estimateVLQSize(tv.uint)).toBe(tv.bytes.length);
    }
  });

  it("Should encode/decode radom numbers", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 4294967295 }), (n) => {
        expect(readVLQ(new SigmaByteReader(toVLQBytes(n)))).to.be.equal(n);
      })
    );
  });
});

describe("Big VLQ encoding/decoding", () => {
  function toBigVLQBytes(value: bigint) {
    return writeBigVLQ(new SigmaByteWriter(100), value).toBytes();
  }

  const testVectors = [
    { uint: 0n, bytes: Uint8Array.from([0x00]) },
    { uint: 126n, bytes: Uint8Array.from([0x7e]) },
    { uint: 127n, bytes: Uint8Array.from([0x7f]) },
    { uint: 128n, bytes: Uint8Array.from([0x80, 0x01]) },
    { uint: 129n, bytes: Uint8Array.from([0x81, 0x01]) },
    { uint: 16383n, bytes: Uint8Array.from([0xff, 0x7f]) },
    { uint: 16384n, bytes: Uint8Array.from([0x80, 0x80, 0x01]) },
    { uint: 16385n, bytes: Uint8Array.from([0x81, 0x80, 0x01]) },
    { uint: 2097151n, bytes: Uint8Array.from([0xff, 0xff, 0x7f]) },
    { uint: 2097152n, bytes: Uint8Array.from([0x80, 0x80, 0x80, 0x01]) },
    { uint: 268435455n, bytes: Uint8Array.from([0xff, 0xff, 0xff, 0x7f]) },
    {
      uint: 268435456n,
      bytes: Uint8Array.from([0x80, 0x80, 0x80, 0x80, 0x01])
    }
  ];

  test.each(testVectors)("Should encode", (tv) => {
    expect(toBigVLQBytes(tv.uint)).toEqual(tv.bytes);
  });

  it("Should fail trying to encode negative values", () => {
    expect(() => {
      toBigVLQBytes(-1n);
    }).toThrow();
  });

  it("Should encode the maximum unsigned 64-bit value", () => {
    expect(toBigVLQBytes(18446744073709551615n)).toEqual(
      Uint8Array.from([0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x01])
    );
  });

  it("Should fail trying to encode values above the unsigned 64-bit range", () => {
    expect(() => {
      toBigVLQBytes(18446744073709551616n);
    }).toThrow(RangeError);
  });

  test.each(testVectors)("Should decode", (tv) => {
    expect(readBigVLQ(new SigmaByteReader(tv.bytes))).toEqual(tv.uint);
  });

  it("Should decode the maximum unsigned 64-bit value", () => {
    expect(
      readBigVLQ(
        new SigmaByteReader(
          Uint8Array.from([0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x01])
        )
      )
    ).toEqual(18446744073709551615n);
  });

  it("Should fail trying to decode values above the unsigned 64-bit range", () => {
    // 2^64, encoded as VLQ
    expect(() => {
      readBigVLQ(
        new SigmaByteReader(
          Uint8Array.from([0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x02])
        )
      );
    }).toThrow(RangeError);
  });

  it("Should fail trying to decode encodings longer than 10 bytes", () => {
    // 1, encoded in 11 bytes: a 64-bit VLQ never exceeds 10 bytes
    expect(() => {
      readBigVLQ(
        new SigmaByteReader(
          Uint8Array.from([0x81, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x00])
        )
      );
    }).toThrow(RangeError);
  });

  it("Should fail trying to decode an empty Buffer", () => {
    expect(() => readBigVLQ(new SigmaByteReader(Uint8Array.from([])))).toThrow(RangeError);
  });

  test.each(testVectors)("Should estimate the byte size of numbers", (tv) => {
    expect(estimateVLQSize(tv.uint)).toBe(tv.bytes.length);
  });

  it("Should encode/decode radom numbers", () => {
    fc.assert(
      fc.property(fc.bigInt({ min: 0n, max: 18446744073709551615n }), (n) => {
        expect(readBigVLQ(new SigmaByteReader(toBigVLQBytes(n)))).to.be.equal(n);
      })
    );
  });
});
