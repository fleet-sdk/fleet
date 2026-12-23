import { ergoTreeHeaderFlags } from "@fleet-sdk/common";
import { hex, validateEcPoint } from "@fleet-sdk/crypto";
import type { SigmaByteReader } from "../coders";
import { SConstant } from "../sigmaConstant";
import { skipExpression } from "./expressionSkipper";

/** Same limit as sigma-rust `ErgoTree::MAX_CONSTANTS_COUNT`. */
const MAX_CONSTANTS_COUNT = 4096;

const P2PK_CONTRACT_PREFIX = hex.decode("0008cd");
const COMPRESSED_PK_LENGTH = 33;
const P2PK_CONTRACT_LENGTH = P2PK_CONTRACT_PREFIX.length + COMPRESSED_PK_LENGTH;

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
  // handles P2PK contracts
  if (
    reader.match(P2PK_CONTRACT_PREFIX) &&
    validateEcPoint(reader.peek(COMPRESSED_PK_LENGTH, P2PK_CONTRACT_PREFIX.length))
  ) {
    return reader.readBytes(P2PK_CONTRACT_LENGTH);
  }

  const start = reader.cursor;
  const header = reader.readByte();

  if (header & ergoTreeHeaderFlags.sizeInclusion) {
    const size = reader.readUInt();
    if (reader.cursor + size > reader.bytes.length) {
      throw new Error("ErgoTree parsing error: unexpected end of input");
    }

    reader.readBytes(size);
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
