import { startsWith } from "@fleet-sdk/common";
import { type ByteInput, ensureBytes, hex } from "@fleet-sdk/crypto";
import { hexToBigInt } from "./bigint";
import { MAX_I8, MAX_I256, MAX_U8, MIN_I256 } from "./numRanges";
import { readBigVLQ, readVLQ } from "./vlq";
import { zigZag32, zigZag64 } from "./zigZag";

export class SigmaByteReader {
  readonly #bytes: Uint8Array;
  #cursor: number;

  get isEmpty(): boolean {
    return this.#bytes.length === this.#cursor;
  }

  get bytes(): Uint8Array {
    return this.#bytes;
  }

  get cursor(): number {
    return this.#cursor;
  }

  constructor(bytes: ByteInput) {
    this.#bytes = ensureBytes(bytes);
    this.#cursor = 0;
  }

  readArray<T>(readFn: (reader: SigmaByteReader, index: number) => T): Array<T> {
    return this.#readItems(this.readUInt(), readFn);
  }

  /**
   * Reads an array prefixed by its length as a single unsigned byte, unlike
   * {@link readArray}, which expects a VLQ-encoded length.
   */
  readU8PrefixedArray<T>(readFn: (reader: SigmaByteReader, index: number) => T): Array<T> {
    return this.#readItems(this.readByte(), readFn);
  }

  #readItems<T>(length: number, readFn: (reader: SigmaByteReader, index: number) => T): Array<T> {
    const items = new Array<T>(length);

    for (let i = 0; i < length; i++) {
      items[i] = readFn(this, i);
    }

    return items;
  }

  readBool(): boolean {
    // Reference (sigmastate CoreDataSerializer): a boolean is `getUByte() != 0`,
    // so any non-zero byte is true — not just the canonical 0x01.
    return this.readByte() !== 0;
  }

  readBits(length: number): ArrayLike<boolean> {
    if (length < 0 || this.#cursor + Math.ceil(length / 8) > this.#bytes.length) {
      throw new RangeError(
        `Reading ${length} bits at position ${this.#cursor} exceeds the input length of ${this.#bytes.length} bytes`
      );
    }

    const bits = new Array<boolean>(length);
    let bitOffset = 0;

    for (let i = 0; i < length; i++) {
      const bit = (this.#bytes[this.#cursor] >> bitOffset++) & 1;
      bits[i] = bit === 1;

      if (bitOffset === 8) {
        bitOffset = 0;
        this.#cursor++;
      }
    }

    if (bitOffset > 0) this.#cursor++;

    return bits;
  }

  readByte(): number {
    if (this.#cursor >= this.#bytes.length) {
      throw new RangeError(
        `Reading a byte at position ${this.#cursor} exceeds the input length of ${this.#bytes.length} bytes`
      );
    }

    return this.#bytes[this.#cursor++];
  }

  readBytes(length: number): Uint8Array {
    if (length < 0 || this.#cursor + length > this.#bytes.length) {
      throw new RangeError(
        `Reading ${length} bytes at position ${this.#cursor} exceeds the input length of ${this.#bytes.length} bytes`
      );
    }

    return this.#bytes.subarray(this.#cursor, (this.#cursor += length));
  }

  /**
   * Advances the cursor without reading the bytes.
   */
  skip(length: number): void {
    if (length < 0 || this.#cursor + length > this.#bytes.length) {
      throw new RangeError(
        `Skipping ${length} bytes at position ${this.#cursor} exceeds the input length of ${this.#bytes.length} bytes`
      );
    }

    this.#cursor += length;
  }

  readUInt(): number {
    return readVLQ(this);
  }

  readBigUInt(): bigint {
    return readBigVLQ(this);
  }

  readI8(): number {
    const byte = this.readByte();
    return byte > MAX_I8 ? byte - (MAX_U8 + 1) : byte;
  }

  readI16(): number {
    return (zigZag32.decode(readBigVLQ(this)) << 16) >> 16;
  }

  readI32(): number {
    return zigZag32.decode(readBigVLQ(this));
  }

  readI64(): bigint {
    return zigZag64.decode(readBigVLQ(this));
  }

  readI256(): bigint {
    const len = readVLQ(this);
    const value = hexToBigInt(hex.encode(this.readBytes(len)));

    if (value < MIN_I256 || value > MAX_I256) {
      throw new RangeError(`Value ${value} is out of range for a 256-bit integer`);
    }

    return value;
  }

  readRemainingBytes(): Uint8Array {
    return this.readBytes(this.#bytes.length - this.#cursor);
  }

  readOption<T>(processor: (r: SigmaByteReader) => T): T | undefined {
    if (this.readByte()) return processor(this);
    return undefined;
  }

  /**
   * Returns bytes without advancing the cursor.
   */
  peek(count: number, offset = 0): Uint8Array {
    const begin = this.#cursor + offset;
    return this.#bytes.subarray(begin, begin + count);
  }

  /**
   * Checks if the current position in the byte array starts with the given bytes.
   */
  match(bytes: Uint8Array, offset = 0): boolean {
    return startsWith(this.#bytes, bytes, this.#cursor + offset);
  }
}
