import { hex } from "@fleet-sdk/crypto";
import { SigmaByteReader } from "../coders";
import { SConstant } from "../sigmaConstant";
import { SFuncType } from "../types";
import { dataSerializer } from "./dataSerializer";
import { LAST_CONSTANT_CODE, OpCodes } from "./opCodes";
import { typeSerializer } from "./typeSerializer";

/**
 * A parsed extension value expression: one node of the sigma-state expression tree,
 * carrying the verbatim bytes it consumed.
 */
export type ParsedExtensionExpression = {
  /** expression type code (0x86 TUPLE, 0x83 COLL, 0x7e UPCAST, 0x7d DOWNCAST,
   *  0xa3 HEIGHT, 0x73 CONSTANT_PLACEHOLDER, 0x70-range func, ...). */
  typeCode: number;
  kind: "constant" | "collection" | "upcast" | "downcast" | "expression";
  /** parsed constant (only when kind === "constant"). */
  constant?: SConstant;
  /** tuple/coll elements (only when kind === "collection"). */
  elements?: ParsedExtensionExpression[];
  /** operand (upcast/downcast/expression wrappers). */
  inner?: ParsedExtensionExpression;
  /** target type code for upcast/downcast. */
  targetTypeCode?: number;
  /** exact hex consumed by this node, for verbatim write-back of non-stripped parts. */
  bytes: string;
  /** number of bytes consumed (cursor advance). */
  byteLength: number;
};

function node(
  reader: SigmaByteReader,
  start: number,
  tag: number,
  kind: ParsedExtensionExpression["kind"],
  rest: Partial<ParsedExtensionExpression>
): ParsedExtensionExpression {
  return {
    ...rest,
    typeCode: tag,
    kind,
    bytes: hex.encode(reader.bytes.subarray(start, reader.cursor)),
    byteLength: reader.cursor - start
  };
}

/**
 * Consumes exactly one serialized extension expression (the extension ROOT) from the reader's
 * current position, advancing the cursor by the bytes it consumed. Layouts follow sigma-rust
 * `ergotree-ir` (`serialization/expr.rs::parse_with_tag`), as `expressionSkipper.ts` does.
 */
export function parseExtensionExpression(
  reader: SigmaByteReader,
  treeVersion?: number
): ParsedExtensionExpression {
  const start = reader.cursor;
  const tag = reader.readByte();
  if (tag === OpCodes.HEIGHT) {
    // A bare HEIGHT is not an EvaluatedValue; HEIGHT is only valid as an operand.
    throw new Error("HEIGHT is not allowed at the extension root.");
  }
  return parseNode(reader, start, tag, treeVersion);
}

/** Reads one operand-position expression: start + tag, then the node parser (no root check). */
function parseElement(reader: SigmaByteReader, treeVersion?: number): ParsedExtensionExpression {
  const start = reader.cursor;
  const tag = reader.readByte();
  return parseNode(reader, start, tag, treeVersion);
}

function parseNode(
  reader: SigmaByteReader,
  start: number,
  tag: number,
  treeVersion?: number
): ParsedExtensionExpression {
  if (tag <= LAST_CONSTANT_CODE) {
    // the tag is the first byte of the constant's type serialization
    const type = typeSerializer.deserialize(reader, tag);
    const constant = new SConstant(type, dataSerializer.deserialize(type, reader, true));
    return node(reader, start, tag, "constant", { constant });
  }

  switch (tag) {
    // i8 count, E x count
    case OpCodes.TUPLE: {
      const count = reader.readI8();
      if (count < 0) {
        throw new Error(`Negative amount of tuple elements: ${count}.`);
      }
      const elements: ParsedExtensionExpression[] = [];
      for (let i = 0; i < count; i++) elements.push(parseElement(reader, treeVersion));
      return node(reader, start, tag, "collection", { elements });
    }
    // vlq count, T, E x count
    case OpCodes.COLL: {
      const count = reader.readUInt();
      const elementType = typeSerializer.deserialize(reader); // element type, not recorded on the node
      // Below ergoTree v3 a function type is not a type the reference accepts (rule 1008).
      if (treeVersion !== undefined && treeVersion < 3 && elementType instanceof SFuncType) {
        throw new Error("Collection of function type requires ergoTree version 3 or above.");
      }
      const elements: ParsedExtensionExpression[] = [];
      for (let i = 0; i < count; i++) elements.push(parseElement(reader, treeVersion));
      return node(reader, start, tag, "collection", { elements });
    }
    // E, T
    case OpCodes.UPCAST: {
      const inner = parseElement(reader, treeVersion);
      const target = typeSerializer.deserialize(reader);
      return node(reader, start, tag, "upcast", { inner, targetTypeCode: target.code });
    }
    case OpCodes.HEIGHT:
      // Operand position only — the root dispatch above rejects a bare HEIGHT.
      return node(reader, start, tag, "expression", {});
    default:
      // Unknown tags are rejected by the type serializer's terminal throw, which names the byte.
      typeSerializer.deserialize(reader, tag);
      throw new Error(`Unexpected extension expression tag '0x${tag.toString(16)}'.`);
  }
}

/**
 * Parses a full extension value from its hex form, rejecting trailing bytes.
 */
export function parseExtensionBytes(
  input: string,
  treeVersion?: number
): ParsedExtensionExpression {
  const reader = new SigmaByteReader(input);
  const parsed = parseExtensionExpression(reader, treeVersion);
  if (!reader.isEmpty) {
    throw new Error("Parsing error: trailing bytes after extension expression.");
  }
  return parsed;
}

/**
 * Returns the extension value's hex with sigma-state's below-v3 Upcast-over-Constant strip
 * applied (`ValueSerializer.serializable`). At ergoTree version 3+, for constant-framed values,
 * and for input that does not parse, the hex is returned unchanged.
 */
export function stripUpcastForVersion(hexValue: string, ergoTreeVersion?: number): string {
  if (ergoTreeVersion === undefined || ergoTreeVersion >= 3) {
    return hexValue;
  }

  let parsed: ParsedExtensionExpression;
  try {
    parsed = parseExtensionBytes(hexValue);
  } catch {
    return hexValue;
  }

  return stripNode(parsed);
}

/** Replaces each Upcast whose operand is a Constant with the operand's bytes, recursively. */
function stripNode(node: ParsedExtensionExpression): string {
  if (node.kind === "constant") {
    return node.bytes;
  }

  if (node.kind === "upcast" && node.inner !== undefined) {
    if (node.inner.kind === "constant") {
      return node.inner.bytes;
    }
    // Keep the opcode and target type, strip the operand in place.
    return (
      node.bytes.slice(0, 2) +
      stripNode(node.inner) +
      node.bytes.slice(2 + 2 * node.inner.byteLength)
    );
  }

  if (node.kind === "collection" && node.elements !== undefined) {
    const operandBytes = node.elements.reduce((sum, element) => sum + element.byteLength, 0);
    const headerHexLength = 2 * (node.byteLength - operandBytes);
    return node.bytes.slice(0, headerHexLength) + node.elements.map(stripNode).join("");
  }

  return node.bytes;
}
