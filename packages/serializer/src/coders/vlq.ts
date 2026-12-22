import { _0n, _7n, _127n, _128n, ensureBigInt } from "@fleet-sdk/common";
import { MAX_U32, MAX_U64 } from "./numRanges";
import type { SigmaByteReader } from "./sigmaByteReader";
import type { SigmaByteWriter } from "./sigmaByteWriter";

/**
 * A **variable-length quantity (VLQ)** is a universal code that uses an arbitrary number
 * of binary octets (eight-bit bytes) to represent an arbitrarily large integer. A VLQ
 * is essentially a base-128 representation of an unsigned integer with the addition of
 * the eighth bit to mark continuation of bytes. VLQ is identical to LEB128 except in
 * endianness. See the example below.
 */

/**
 * Write an unsigned integer value as VLQ to a `SigmaByteWriter`.
 * @param value: Integer value
 * @param writer: Sigma writer
 * @returns Sigma writer passed as function argument.
 */
export function writeVLQ(writer: SigmaByteWriter, value: number): SigmaByteWriter {
  // source: https://stackoverflow.com/a/3564685
  if (value === 0) return writer.write(0);
  if (value < 0) {
    throw new RangeError("Variable Length Quantity not supported for negative numbers.");
  }
  if (value > MAX_U32) {
    throw new RangeError(`Value ${value} is out of range for an unsigned 32-bit integer`);
  }

  // Divide instead of shifting: JS bitwise operators truncate to 32 bits, so
  // `>>` corrupts every value >= 2^31.
  let val = value;
  do {
    let lower7bits = val % 128;
    val = Math.floor(val / 128);
    if (val > 0) lower7bits |= 0x80;
    writer.write(lower7bits);
  } while (val > 0);

  return writer;
}

/**
 * Decode VLQ bytes to an unsigned integer value
 * @param reader VLQ bytes
 * @returns Unsigned integer value
 */
export function readVLQ(reader: SigmaByteReader): number {
  if (reader.isEmpty) {
    return 0;
  }

  let value = 0;
  let shift = 0;
  let lower7bits = 0;

  do {
    lower7bits = reader.readByte();
    // Multiply instead of shifting: JS bitwise operators truncate to 32 bits,
    // so `<<` corrupts every value >= 2^31.
    value += (lower7bits & 0x7f) * 2 ** shift;
    shift += 7;
  } while ((lower7bits & 0x80) !== 0);

  if (value > MAX_U32) {
    throw new RangeError(`Value ${value} is out of range for an unsigned 32-bit integer`);
  }

  return value;
}

/**
 * Write an unsigned integer value as VLQ to a `SigmaByteWriter`.
 * @param value: Big integer value
 * @param writer: Sigma writer
 * @returns Sigma writer passed as function argument.
 */
export function writeBigVLQ(writer: SigmaByteWriter, value: bigint): SigmaByteWriter {
  // source: https://stackoverflow.com/a/3564685

  if (value === _0n) return writer.write(0);
  if (value < _0n) {
    throw new RangeError("Variable Length Quantity not supported for negative numbers");
  }
  if (value > MAX_U64) {
    throw new RangeError(`Value ${value} is out of range for an unsigned 64-bit integer`);
  }

  let val = value;
  do {
    let lower7bits = Number(val & _127n);
    val >>= _7n;
    if (val > 0) lower7bits |= 0x80;
    writer.write(lower7bits);
  } while (val > 0);

  return writer;
}

/**
 * Decode VLQ bytes to an unsigned big integer value
 * @param reader VLQ bytes
 * @returns Unsigned integer value
 */
export function readBigVLQ(reader: SigmaByteReader): bigint {
  if (reader.isEmpty) return _0n;

  let value = _0n;
  let shift = _0n;
  let byteCount = 0;
  let lower7bits: bigint;

  do {
    lower7bits = BigInt(reader.readByte());
    byteCount++;
    value |= (lower7bits & _127n) << shift;
    shift += _7n;

    // The reference `getULong` reads at most 10 bytes (shifts 0..63) and
    // returns a 64-bit value: longer encodings are an error there, and a
    // 10-byte encoding whose value exceeds 2^64 - 1 does not round-trip.
    if (byteCount > 10 || value > MAX_U64) {
      throw new RangeError(`Value ${value} is out of range for an unsigned 64-bit integer`);
    }
  } while ((lower7bits & _128n) !== _0n);

  return value;
}

/**
 * Estimates the byte size of a given unsigned integer.
 * @param value: the value to be evaluated.
 * @returns the byte size of the value.
 */
export function estimateVLQSize(value: number | bigint | string): number {
  let size = 0;
  let val = value;
  if (typeof val === "number") {
    do {
      size++;
      val = Math.floor(val / 128);
    } while (val > 0);

    return size;
  }

  val = ensureBigInt(val);
  do {
    size++;
    val /= _128n;
  } while (val > _0n);

  return size;
}
