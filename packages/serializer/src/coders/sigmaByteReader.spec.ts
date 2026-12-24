import { describe, expect, it } from "vitest";
import { MAX_I256, MIN_I256 } from "./numRanges";
import { SigmaByteReader } from "./sigmaByteReader";

const u8a = (bytes: number[]) => new Uint8Array(bytes);

describe("Sigma byte reader", () => {
  it("should read bytes and move the cursor", () => {
    const bytes = u8a([0x01, 0x02, 0x03, 0x04]);
    const reader = new SigmaByteReader(bytes);

    expect(reader.readByte()).toBe(0x01);
    expect(reader.readBytes(2)).toEqual(u8a([0x02, 0x03]));
    expect(reader.readByte()).toBe(0x04);
  });

  it("should peek bytes ahead but not move the cursor", () => {
    const bytes = u8a([0x01, 0x02, 0x03, 0x04]);
    const reader = new SigmaByteReader(bytes);

    expect(reader.peek(1)).toEqual(u8a([0x01]));
    expect(reader.peek(2)).toEqual(u8a([0x01, 0x02]));
    expect(reader.peek(10)).toEqual(u8a([0x01, 0x02, 0x03, 0x04])); // read all bytes if length is greater than available bytes

    expect(reader.readByte()).toBe(0x01); // move cursor
    expect(reader.peek(1)).toEqual(u8a([0x02]));
  });

  it("should peek bytes ahead but not move the cursor with offset", () => {
    const bytes = u8a([0x01, 0x02, 0x03, 0x04]);
    const reader = new SigmaByteReader(bytes);

    expect(reader.peek(1, 1)).toEqual(u8a([0x02]));
    expect(reader.peek(2, 2)).toEqual(u8a([0x03, 0x04]));
    expect(reader.peek(10, 2)).toEqual(u8a([0x03, 0x04])); // read all bytes if length is greater than available bytes

    expect(reader.readByte()).toBe(0x01); // move cursor
    expect(reader.peek(1, 2)).toEqual(u8a([0x04]));
  });

  it("should match bytes ahead", () => {
    const bytes = u8a([0x01, 0x02, 0x03, 0x04]);
    const reader = new SigmaByteReader(bytes);

    expect(reader.match(u8a([0x01, 0x02]))).toBe(true);
    expect(reader.match(u8a([0x02, 0x03]))).toBe(false);

    expect(reader.match(u8a([0x01, 0x02, 0x03, 0x04]))).toBe(true);
    expect(reader.match(u8a([0x01, 0x02, 0x03, 0x04, 0x05]))).toBe(false);

    expect(reader.readByte()).toBe(0x01); // move cursor
    expect(reader.match(u8a([0x02, 0x03]))).toBe(true);
  });

  it("should match bytes ahead with offset", () => {
    const bytes = u8a([0x01, 0x02, 0x03, 0x04, 0x05, 0x06]);
    const reader = new SigmaByteReader(bytes);

    expect(reader.match(u8a([0x03, 0x04]), 2)).toBe(true);
    expect(reader.match(u8a([0x01, 0x02]), 1)).toBe(false);

    expect(reader.match(u8a([0x04, 0x05, 0x06]), 3)).toBe(true);
    expect(reader.match(u8a([0x04, 0x05, 0x06, 0x07]), 3)).toBe(false);
  });

  it("should read a boolean as false only for a zero byte", () => {
    // Reference (sigmastate CoreDataSerializer): `r.getUByte() != 0` —
    // any non-zero byte is true, not just 0x01.
    expect(new SigmaByteReader(u8a([0x00])).readBool()).toBe(false);
    expect(new SigmaByteReader(u8a([0x01])).readBool()).toBe(true);
    expect(new SigmaByteReader(u8a([0x02])).readBool()).toBe(true);
    expect(new SigmaByteReader(u8a([0x7f])).readBool()).toBe(true);
    expect(new SigmaByteReader(u8a([0x80])).readBool()).toBe(true);
    expect(new SigmaByteReader(u8a([0xff])).readBool()).toBe(true);
  });

  it("should throw when reading a byte past the end of the input", () => {
    const reader = new SigmaByteReader(u8a([0x01]));

    expect(reader.readByte()).toBe(0x01);
    expect(() => reader.readByte()).toThrow(RangeError);
    expect(() => new SigmaByteReader(u8a([])).readByte()).toThrow(RangeError);
  });

  it("should throw when reading more bytes than remain", () => {
    const reader = new SigmaByteReader(u8a([0x01, 0x02, 0x03]));

    expect(reader.readBytes(2)).toEqual(u8a([0x01, 0x02]));
    expect(() => reader.readBytes(2)).toThrow(RangeError);
    expect(reader.readBytes(1)).toEqual(u8a([0x03])); // exact remainder still works
    expect(() => reader.readBytes(1)).toThrow(RangeError);
    expect(() => reader.readBytes(-1)).toThrow(RangeError);
  });

  it("should throw when reading bits past the end of the input", () => {
    const reader = new SigmaByteReader(u8a([0xff]));

    expect(reader.readBits(8)).toEqual([true, true, true, true, true, true, true, true]);
    expect(() => reader.readBits(1)).toThrow(RangeError);
    expect(() => new SigmaByteReader(u8a([0xff])).readBits(9)).toThrow(RangeError);
  });

  it("should throw on a VLQ truncated with the continuation bit set", () => {
    expect(() => new SigmaByteReader(u8a([0x80])).readUInt()).toThrow(RangeError);
    expect(() => new SigmaByteReader(u8a([0x80])).readBigUInt()).toThrow(RangeError);
    expect(() => new SigmaByteReader(u8a([0xff, 0xff])).readUInt()).toThrow(RangeError);
  });

  it("should throw when a length-prefixed field is truncated", () => {
    // SLong header is not involved here: readI256 reads a VLQ length (5) and then
    // expects 5 bytes, but only 2 remain.
    const reader = new SigmaByteReader(u8a([0x05, 0x01, 0x02]));
    expect(() => reader.readI256()).toThrow(RangeError);
  });

  it("should read boundary BigInt values", () => {
    // MAX_I256: VLQ length 32 + 0x7fff…ff
    const maxReader = new SigmaByteReader(u8a([0x20, 0x7f, ...new Array(31).fill(0xff)]));
    expect(maxReader.readI256()).toBe(MAX_I256);

    // MIN_I256: VLQ length 32 + 0x8000…00
    const minReader = new SigmaByteReader(u8a([0x20, 0x80, ...new Array(31).fill(0x00)]));
    expect(minReader.readI256()).toBe(MIN_I256);
  });

  it("should reject BigInt values that don't fit in 256 bits", () => {
    const i256Err = "out of range for a 256-bit integer";

    // MAX_I256 + 1 (2^255): VLQ length 33 + 0x008000…00
    const overMaxReader = new SigmaByteReader(u8a([0x21, 0x00, 0x80, ...new Array(31).fill(0x00)]));
    expect(() => overMaxReader.readI256()).to.throw(i256Err);

    // MIN_I256 - 1 (-2^255 - 1): VLQ length 33 + 0xff7fff…ff
    const underMinReader = new SigmaByteReader(
      u8a([0x21, 0xff, 0x7f, ...new Array(31).fill(0xff)])
    );
    expect(() => underMinReader.readI256()).to.throw(i256Err);
  });

  it("should read remaining bytes", () => {
    const bytes = u8a([0x01, 0x02, 0x03, 0x04]);
    const reader = new SigmaByteReader(bytes);

    expect(reader.readByte()).toBe(0x01);
    expect(reader.readRemainingBytes()).toEqual(u8a([0x02, 0x03, 0x04]));
    expect(reader.readRemainingBytes()).toEqual(new Uint8Array(0)); // no bytes left
  });

  it.each([0, 1, 127, 128, 255])("should read a u8-prefixed array of %i items", (length) => {
    const items = Array.from({ length }, (_, i) => i);
    const reader = new SigmaByteReader(u8a([length, ...items]));

    expect(reader.readU8PrefixedArray((r, i) => [r.readByte(), i])).toEqual(
      items.map((x) => [x, x])
    );
    expect(reader.isEmpty).toBe(true);
  });

  it("should skip bytes", () => {
    const reader = new SigmaByteReader("01020304");
    reader.skip(3);
    expect(reader.readByte()).toBe(4);
    reader.skip(0);
    expect(reader.isEmpty).toBe(true);
    expect(() => reader.skip(1)).toThrow(RangeError);
    expect(() => reader.skip(-1)).toThrow(RangeError);
    expect(reader.cursor).toBe(4);
  });
});
