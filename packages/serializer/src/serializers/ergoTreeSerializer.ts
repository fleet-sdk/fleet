import { ergoTreeHeaderFlags } from "@fleet-sdk/common";
import type { SigmaByteReader } from "../coders";
import { SConstant } from "../sigmaConstant";
import { skipBytes, skipExpression } from "./expressionSkipper";

/** Same limit as sigma-rust `ErgoTree::MAX_CONSTANTS_COUNT`. */
const MAX_CONSTANTS_COUNT = 4096;

/**
 * Reads one serialized ErgoTree from the reader and returns its original bytes.
 *
 * Trees with the size flag are read by their declared size. Trees without it are
 * walked (constants, when segregated, then the root expression) to find where they end.
 *
 * The returned array is a view over the reader's buffer (no copy), like every other
 * `SigmaByteReader` read; copy it if the source buffer may be mutated.
 */
export function readErgoTree(reader: SigmaByteReader): Uint8Array {
  const start = reader.cursor;
  const header = reader.readByte();

  if (header & ergoTreeHeaderFlags.sizeInclusion) {
    skipBytes(reader, reader.readUInt());
  } else {
    if (header & ergoTreeHeaderFlags.constantSegregation) {
      const count = reader.readUInt();
      if (count > MAX_CONSTANTS_COUNT) {
        throw new Error("ErgoTree parsing error: too many constants.");
      }

      for (let i = 0; i < count; i++) SConstant.from(reader);
    }

    skipExpression(reader);
  }

  return reader.bytes.subarray(start, reader.cursor);
}
