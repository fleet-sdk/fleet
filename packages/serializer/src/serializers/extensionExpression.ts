import { hex } from "@fleet-sdk/crypto";
import { SigmaByteReader } from "../coders";
import { SConstant } from "../sigmaConstant";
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
 * Consumes exactly one serialized extension expression from the reader's current position,
 * advancing the cursor by the bytes it consumed. Layouts follow sigma-rust `ergotree-ir`
 * (`serialization/expr.rs::parse_with_tag`), as `expressionSkipper.ts` does.
 */
export function parseExtensionExpression(reader: SigmaByteReader): ParsedExtensionExpression {
  const start = reader.cursor;
  const tag = reader.readByte();

  if (tag <= LAST_CONSTANT_CODE) {
    // the tag is the first byte of the constant's type serialization
    const type = typeSerializer.deserialize(reader, tag);
    const constant = new SConstant(type, dataSerializer.deserialize(type, reader, true));
    return node(reader, start, tag, "constant", { constant });
  }

  switch (tag) {
    // u8 count, E x count
    case OpCodes.TUPLE: {
      const count = reader.readByte();
      const elements: ParsedExtensionExpression[] = [];
      for (let i = 0; i < count; i++) elements.push(parseExtensionExpression(reader));
      return node(reader, start, tag, "collection", { elements });
    }
    // vlq count, T, E x count
    case OpCodes.COLL: {
      const count = reader.readUInt();
      typeSerializer.deserialize(reader); // element type, not recorded on the node
      const elements: ParsedExtensionExpression[] = [];
      for (let i = 0; i < count; i++) elements.push(parseExtensionExpression(reader));
      return node(reader, start, tag, "collection", { elements });
    }
    // E, T
    case OpCodes.UPCAST: {
      const inner = parseExtensionExpression(reader);
      const target = typeSerializer.deserialize(reader);
      return node(reader, start, tag, "upcast", { inner, targetTypeCode: target.code });
    }
    case OpCodes.HEIGHT:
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
export function parseExtensionBytes(input: string): ParsedExtensionExpression {
  const reader = new SigmaByteReader(input);
  const parsed = parseExtensionExpression(reader);
  if (!reader.isEmpty) {
    throw new Error("Parsing error: trailing bytes after extension expression.");
  }
  return parsed;
}
