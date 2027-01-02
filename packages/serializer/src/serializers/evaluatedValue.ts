import { type Box, ergoTreeHeaderFlags } from "@fleet-sdk/common";
import { hex, utf8 } from "@fleet-sdk/crypto";
import { SigmaByteReader, SigmaByteWriter, estimateVLQSize } from "../coders";
import {
  SCollType,
  type SFuncType,
  type SOptionType,
  STupleType,
  type SType,
  type STypeVarType
} from "../types";
import { descriptors, isColl, isSameType, isTuple } from "../types/descriptors";
import { deserializeBox } from "./boxSerializer";
import { dataSerializer, deserializeConstantData, skipSigmaBoolean } from "./dataSerializer";
import { skipData } from "./dataSkipper";
import { LAST_CONSTANT_CODE, OpCodes } from "./opCodes";
import { deserializeType, hasMalformedName, typeSerializer } from "./typeSerializer";

const MAX_DEPTH = 110;
const MAX_DEPTH_ERROR = "Parsing error: max depth exceeded.";
const MAX_USHORT = 0xffff;
const TRUE_CONSTANT_BYTES = new Uint8Array([descriptors.bool.code, 0x01]);
const FALSE_CONSTANT_BYTES = new Uint8Array([descriptors.bool.code, 0x00]);

/**
 * Tracks active JVM `r.level` across `Constant(SBox)` deserialization, which re-enters
 * `readEvaluatedValue` via `deserializeBox` -> `readRegisters`.
 */
let nestedDepth = 0;

type ParsedExpr = {
  bytes: Uint8Array;
  type: SType;
  boolConstant?: boolean;
  canonicalized: boolean;
};

/**
 * Mirrors JVM `ValidationRules.CheckV6Type` (rule 1019, `ValidationRules.scala:165-195`):
 * `SOption`, `SHeader`, and `SUnsignedBigInt` are rejected anywhere inside a register or
 * context-extension type, recursively through `STuple` and `SCollection`.
 */
function findV6OnlyType(type: SType): SType | undefined {
  if (isTuple(type)) {
    for (const item of type.elementsType) {
      const found = findV6OnlyType(item);
      if (found) return found;
    }
    return undefined;
  }
  if (isColl(type)) {
    return findV6OnlyType(type.elementsType);
  }

  if (
    type.code === descriptors.option.code ||
    type.code === descriptors.header.code ||
    type.code === descriptors.unsignedBigInt.code
  ) {
    return type;
  }
  return undefined;
}

function assertNoV6OnlyType(type: SType): void {
  const forbidden = findV6OnlyType(type);
  if (forbidden) {
    throw new Error(
      `Parsing error: V6 type '${forbidden.toString()}' is not allowed in registers or context extensions.`
    );
  }
}

function isNumericType(type: SType): boolean {
  switch (type.code) {
    case descriptors.byte.code:
    case descriptors.short.code:
    case descriptors.int.code:
    case descriptors.long.code:
    case descriptors.bigInt.code:
    case descriptors.unsignedBigInt.code:
      return true;
    default:
      return false;
  }
}

/** Mirrors JVM `TypeSerializer.serialize` (`TypeSerializer.scala:28-129`); rejects tuple types with < 2 items. */
function writeCanonicalType(type: SType, out: number[]): void {
  if (type.embeddable) {
    out.push(type.code);
    return;
  }
  if (isColl(type) || type.code === descriptors.option.code) {
    const isOpt = !isColl(type);
    const elem = (type as SCollType | SOptionType).elementsType;
    const base = isOpt ? descriptors.option.code : descriptors.coll.simpleCollTypeCode;
    const nested = isOpt
      ? descriptors.option.optionCollectionTypeCode
      : descriptors.coll.nestedCollTypeCode;
    if (elem.embeddable) {
      out.push(base + elem.code);
    } else if (isColl(elem) && elem.elementsType.embeddable) {
      out.push(nested + elem.elementsType.code);
    } else {
      out.push(base);
      writeCanonicalType(elem, out);
    }
    return;
  }
  if (isTuple(type)) {
    const items = type.elementsType;
    if (items.length < 2) {
      throw new Error("Parsing error: tuple type with less than 2 items cannot be serialized.");
    }
    if (items.length === 2) {
      const [left, right] = items;
      if (left.embeddable && left.code === right.code) {
        out.push(descriptors.tuple.symmetricPairTypeCode + left.code);
      } else if (left.embeddable) {
        out.push(descriptors.tuple.pairOneTypeCode + left.code);
        writeCanonicalType(right, out);
      } else if (right.embeddable) {
        out.push(descriptors.tuple.pairTwoTypeCode + right.code);
        writeCanonicalType(left, out);
      } else {
        out.push(descriptors.tuple.pairOneTypeCode);
        writeCanonicalType(left, out);
        writeCanonicalType(right, out);
      }
      return;
    }
    if (items.length === 3) out.push(descriptors.tuple.tripleTypeCode);
    else if (items.length === 4) out.push(descriptors.tuple.quadrupleTypeCode);
    else out.push(descriptors.tuple.genericTupleTypeCode, items.length);
    for (const item of items) writeCanonicalType(item, out);
    return;
  }
  if (type.code === descriptors.func.code) {
    const fn = type as SFuncType;
    out.push(descriptors.func.code, fn.domain.length);
    for (const d of fn.domain) writeCanonicalType(d, out);
    writeCanonicalType(fn.range, out);
    out.push(fn.tpeParams.length);
    for (const p of fn.tpeParams) writeCanonicalType(p, out);
    return;
  }
  if (type.code === descriptors.typeVar.code) {
    // JDK `new String(_, UTF_8).getBytes(UTF_8)` replacement rules are not modeled: fail closed.
    if (hasMalformedName(type as STypeVarType)) {
      throw new Error("Parsing error: malformed type variable names are not supported.");
    }
    const name = utf8.decode((type as STypeVarType).name);
    out.push(descriptors.typeVar.code, name.length, ...name);
    return;
  }
  out.push(type.code); // SUnit, SBox, SAvlTree, SAny, SContext, SString, SHeader, SPreHeader, SGlobal
}

function serializeCanonicalType(type: SType): Uint8Array {
  const out: number[] = [];
  writeCanonicalType(type, out);
  return Uint8Array.from(out);
}

/** Rejects the register types the JVM refuses to read (rule 1019) or to write back. */
export function assertRegisterType(type: SType): void {
  assertNoV6OnlyType(type);
  writeCanonicalType(type, []);
}

/** JVM `SigmaBoolean.serializer.parse` adds one `r.level` per node (`SigmaBoolean.scala:71-103`). */
function sigmaBooleanDepth(reader: SigmaByteReader, level: number): number {
  if (level > MAX_DEPTH) {
    throw new Error(MAX_DEPTH_ERROR);
  }
  const op = reader.readByte();
  if (op !== OpCodes.AND && op !== OpCodes.OR && op !== OpCodes.ATLEAST) {
    skipSigmaBoolean(reader, op);
    return level;
  }
  if (op === OpCodes.ATLEAST) reader.readUInt(); // k
  const count = reader.readUInt();
  let deepest = level;
  for (let i = 0; i < count; i++) {
    deepest = Math.max(deepest, sigmaBooleanDepth(reader, level + 1));
  }
  return deepest;
}

/** JVM `CoreDataSerializer.deserialize` adds one depth level per nested data value and SigmaBoolean node. */
function dataDepth(type: SType, data: unknown, level: number): number {
  if (type.code === descriptors.sigmaProp.code) {
    // `dataSerializer.deserialize` unwraps ProveDlog to its 33-byte group element (prefix <= 0x03).
    const bytes = data as Uint8Array;
    return bytes[0] <= 0x03 ? level + 1 : sigmaBooleanDepth(new SigmaByteReader(bytes), level + 1);
  }

  let deepest = level;
  if (isTuple(type)) {
    const items = data as unknown[];
    for (let i = 0; i < type.elementsType.length; i++) {
      deepest = Math.max(deepest, dataDepth(type.elementsType[i], items[i], level + 1));
    }
  } else if (
    isColl(type) &&
    type.elementsType.code !== descriptors.bool.code &&
    type.elementsType.code !== descriptors.byte.code
  ) {
    for (const item of data as unknown[]) {
      deepest = Math.max(deepest, dataDepth(type.elementsType, item, level + 1));
    }
  }
  return deepest;
}

function isZeroWidthType(type: SType): boolean {
  if (type.code === descriptors.unit.code) return true;
  if (isColl(type)) return isZeroWidthType(type.elementsType);
  if (isTuple(type)) return type.elementsType.every(isZeroWidthType);
  return false;
}

function hasZeroWidthColl(type: SType): boolean {
  if (isColl(type)) {
    return isZeroWidthType(type.elementsType) || hasZeroWidthColl(type.elementsType);
  }
  if (isTuple(type)) return type.elementsType.some(hasZeroWidthColl);
  return false;
}

/**
 * JVM `ErgoBoxCandidate.parseBodyWithIndexedDigests` reads a nested box's ErgoTree on the same
 * reader (`ErgoBoxCandidate.scala:194`, `ErgoTreeSerializer.scala:155-166`): segregated constants
 * add `CoreDataSerializer` levels from the box level and the root adds one `ValueSerializer` level.
 *
 * This only measures. A sized tree gets here unparsed, and the JVM keeps trees that fail a
 * validation rule (`UnparsedErgoTree`), so data that cannot be walked ends the measure instead of
 * rejecting the box (while a type-depth overflow still rejects, as `DeserializeCallDepthExceeded`
 * does not degrade on the node). A constant holding a box or a zero-width collection ends the
 * measure too: re-reading nested boxes is exponential in nesting depth, and zero-width collections
 * degrade on the node (rule 1020) rather than allocating elements.
 */
function assertNestedTreeDepth(tree: Uint8Array, boxDepth: number): void {
  let deepest = boxDepth;

  const walk = (type: SType, r: SigmaByteReader, level: number): void => {
    deepest = Math.max(deepest, level);
    if (type.code === descriptors.box.code || hasZeroWidthColl(type)) {
      throw new Error("Stop nested tree depth walk.");
    }

    if (type.code === descriptors.sigmaProp.code) {
      deepest = Math.max(deepest, sigmaBooleanDepth(r, level + 1));
    } else if (isTuple(type)) {
      for (const item of type.elementsType) walk(item, r, level + 1);
    } else if (
      isColl(type) &&
      type.elementsType.code !== descriptors.bool.code &&
      type.elementsType.code !== descriptors.byte.code
    ) {
      for (let i = readUShort(r); i > 0; i--) walk(type.elementsType, r, level + 1);
    } else {
      skipData(type, r);
    }
  };

  try {
    const r = new SigmaByteReader(tree);
    const header = r.readByte();
    const sized = (header & ergoTreeHeaderFlags.sizeInclusion) !== 0;
    if (sized) r.readUInt();
    // A sized tree below v3 degrades on `SFunc` or `SUnsignedBigInt` (rules 1018 and 1017).
    const v3Types = !sized || (header & 0x07) >= 3;
    if (header & ergoTreeHeaderFlags.constantSegregation) {
      // Mirrors JVM `ErgoTreeSerializer.deserializeConstants`: `r.getUInt().toInt <= 0` -> empty.
      const count = r.readUInt() | 0;
      for (let i = 0; i < count; i++) {
        walk(deserializeType(r, 0, undefined, v3Types), r, boxDepth + 1);
      }
    }

    deepest = Math.max(deepest, boxDepth + 1);
    const tag = r.readByte();
    if (tag <= LAST_CONSTANT_CODE) walk(deserializeType(r, 0, tag, v3Types), r, boxDepth + 2);
  } catch (err) {
    // `DeserializeCallDepthExceeded` (type depth > 8 or value depth > 110) does not degrade to UnparsedErgoTree.
    if (/nested type depth|max depth exceeded/i.test(String(err))) throw err;
  }

  if (deepest > MAX_DEPTH) {
    throw new Error(MAX_DEPTH_ERROR);
  }
}

/** Mirrors scorex `getUShort`: `getULong().toInt`, then a 0..65535 range check. */
function readUShort(reader: SigmaByteReader): number {
  const value = Number(BigInt.asIntN(32, reader.readBigUInt()));
  if (value < 0 || value > MAX_USHORT) {
    throw new Error(`Parsing error: collection length ${value} is out of range 0..${MAX_USHORT}.`);
  }
  return value;
}

function encodeBoolConstColl(bits: ArrayLike<boolean>): Uint8Array {
  const len = bits.length;
  const writer = new SigmaByteWriter(1 + estimateVLQSize(len) + Math.ceil(len / 8));
  return writer.write(OpCodes.COLL_OF_BOOL_CONST).writeUInt(len).writeBits(bits).toBytes();
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function concatParts(prefix: Uint8Array, items: ParsedExpr[], suffix?: Uint8Array): Uint8Array {
  let total = prefix.length + (suffix ? suffix.length : 0);
  for (const item of items) total += item.bytes.length;
  const out = new Uint8Array(total);
  out.set(prefix, 0);
  let offset = prefix.length;
  for (const item of items) {
    out.set(item.bytes, offset);
    offset += item.bytes.length;
  }
  if (suffix) out.set(suffix, offset);
  return out;
}

function parseBoolConstColl(reader: SigmaByteReader, start: number): ParsedExpr {
  const size = readUShort(reader);
  const bits = reader.readBits(size);
  const raw = reader.bytes.subarray(start, reader.cursor);
  const encoded = encodeBoolConstColl(bits);
  const canonicalized = !bytesEqual(raw, encoded);
  return {
    bytes: canonicalized ? encoded : raw,
    type: new SCollType(descriptors.bool),
    canonicalized
  };
}

function parseConcreteColl(reader: SigmaByteReader, start: number, depth: number): ParsedExpr {
  const size = readUShort(reader);
  const elementType = typeSerializer.deserialize(reader);
  const canonicalElemType = serializeCanonicalType(elementType);
  const rawHeader = reader.bytes.subarray(start, reader.cursor);
  const canonicalHeader = new SigmaByteWriter(1 + estimateVLQSize(size) + canonicalElemType.length)
    .write(OpCodes.COLL)
    .writeUInt(size)
    .writeBytes(canonicalElemType)
    .toBytes();

  const items: ParsedExpr[] = [];
  let anyCanonicalized = !bytesEqual(rawHeader, canonicalHeader);
  const isBoolColl = elementType.code === descriptors.bool.code;
  const boolBits: boolean[] = isBoolColl ? new Array<boolean>(size) : [];

  for (let i = 0; i < size; i++) {
    const item = readChildExpr(reader, depth + 1);
    if (!isSameType(item.type, elementType)) {
      throw new Error(
        `Parsing error: collection element type '${item.type.toString()}' does not match '${elementType.toString()}'.`
      );
    }
    if (item.canonicalized) anyCanonicalized = true;
    if (isBoolColl) {
      boolBits[i] = item.boolConstant as boolean;
    }
    items.push(item);
  }

  const collType = new SCollType(elementType);

  // Mirrors ConcreteCollection.companion (`values.scala:871-875`): in this fail-closed grammar
  // every SBoolean child is a boolean constant, so every 0x83 Coll[Boolean] packs to 0x85.
  if (isBoolColl) {
    return {
      bytes: encodeBoolConstColl(boolBits),
      type: collType,
      canonicalized: true
    };
  }

  const bytes = anyCanonicalized
    ? concatParts(canonicalHeader, items)
    : reader.bytes.subarray(start, reader.cursor);

  return {
    bytes,
    type: collType,
    canonicalized: anyCanonicalized
  };
}

function parseTuple(reader: SigmaByteReader, start: number, depth: number): ParsedExpr {
  const count = reader.readI8();
  if (count < 0) {
    throw new Error(`Parsing error: negative amount of tuple elements: ${count}.`);
  }
  const headerEnd = reader.cursor;

  const items: ParsedExpr[] = [];
  const itemTypes: SType[] = [];
  let anyCanonicalized = false;

  for (let i = 0; i < count; i++) {
    const item = readChildExpr(reader, depth + 1);
    if (item.canonicalized) anyCanonicalized = true;
    itemTypes.push(item.type);
    items.push(item);
  }

  const bytes = anyCanonicalized
    ? concatParts(reader.bytes.subarray(start, headerEnd), items)
    : reader.bytes.subarray(start, reader.cursor);

  return {
    bytes,
    type: new STupleType(itemTypes),
    canonicalized: anyCanonicalized
  };
}

function readConstantExpr(
  reader: SigmaByteReader,
  start: number,
  tag: number,
  depth: number
): ParsedExpr {
  const type = typeSerializer.deserialize(reader, tag);
  const dataStart = reader.cursor;
  let data: unknown;
  try {
    data = deserializeConstantData(type, reader, depth + 1, (boxReader, boxDepth) => {
      const prevDepth = nestedDepth;
      nestedDepth = boxDepth;
      try {
        const box = deserializeBox(boxReader) as Box<bigint>;
        assertNestedTreeDepth(hex.decode(box.ergoTree), boxDepth);
        return box;
      } finally {
        nestedDepth = prevDepth;
      }
    });
  } catch (err) {
    if (/type not implemented/i.test(String(err))) {
      assertNoV6OnlyType(type);
    }
    throw err;
  }

  if (dataDepth(type, data, depth + 2) > MAX_DEPTH) {
    throw new Error(MAX_DEPTH_ERROR);
  }

  // Re-encode constants as the JVM does: canonical type descriptors, non-0/1 booleans,
  // padded VLQ/wrapped integers, spare Coll[Boolean] bits, and nested Box registers.
  const rawType = reader.bytes.subarray(start, dataStart);
  const canonicalType = serializeCanonicalType(type);
  const rawData = reader.bytes.subarray(dataStart, reader.cursor);
  const encodedData = dataSerializer
    .serialize(data, type, new SigmaByteWriter(2 * rawData.length + 16))
    .toBytes();
  const canonicalized = !bytesEqual(rawType, canonicalType) || !bytesEqual(rawData, encodedData);

  return {
    bytes: canonicalized
      ? concatParts(canonicalType, [], encodedData)
      : reader.bytes.subarray(start, reader.cursor),
    type,
    boolConstant: type.code === descriptors.bool.code ? Boolean(data) : undefined,
    canonicalized
  };
}

function readChildExpr(reader: SigmaByteReader, depth: number): ParsedExpr {
  if (depth >= MAX_DEPTH) {
    throw new Error("Parsing error: max depth exceeded.");
  }
  if (reader.isEmpty) {
    throw new Error("Parsing error: unexpected end of input.");
  }

  const start = reader.cursor;
  const tag = reader.readByte();

  if (tag <= LAST_CONSTANT_CODE) {
    return readConstantExpr(reader, start, tag, depth);
  }

  switch (tag) {
    case OpCodes.TRUE:
      return {
        bytes: TRUE_CONSTANT_BYTES,
        type: descriptors.bool,
        boolConstant: true,
        canonicalized: true
      };
    case OpCodes.FALSE:
      return {
        bytes: FALSE_CONSTANT_BYTES,
        type: descriptors.bool,
        boolConstant: false,
        canonicalized: true
      };
    case OpCodes.GROUP_GENERATOR:
      return {
        bytes: reader.bytes.subarray(start, reader.cursor),
        type: descriptors.groupElement,
        canonicalized: false
      };
    case OpCodes.COLL_OF_BOOL_CONST:
      return parseBoolConstColl(reader, start);
    case OpCodes.COLL:
      return parseConcreteColl(reader, start, depth);
    case OpCodes.TUPLE:
      return parseTuple(reader, start, depth);
    case OpCodes.HEIGHT:
      return {
        bytes: reader.bytes.subarray(start, reader.cursor),
        type: descriptors.int,
        canonicalized: false
      };
    case OpCodes.UPCAST:
    case OpCodes.DOWNCAST: {
      const inner = readChildExpr(reader, depth + 1);
      const targetStart = reader.cursor;
      const target = typeSerializer.deserialize(reader);
      if (!isNumericType(target)) {
        throw new Error(
          `Parsing error: cast target type '${target.toString()}' is not a numeric type.`
        );
      }
      if (!isNumericType(inner.type)) {
        throw new Error(
          `Parsing error: cast operand type '${inner.type.toString()}' is not a numeric type.`
        );
      }
      const bytes = inner.canonicalized
        ? concatParts(
            reader.bytes.subarray(start, start + 1),
            [inner],
            reader.bytes.subarray(targetStart, reader.cursor)
          )
        : reader.bytes.subarray(start, reader.cursor);
      return { bytes, type: target, canonicalized: inner.canonicalized };
    }
    default:
      // Fail closed: the JVM type-checks and re-serializes every child expression.
      throw new Error(
        `Parsing error: unsupported expression '0x${tag.toString(16)}' in evaluated value.`
      );
  }
}

export type EvaluatedValueResult = {
  hex: string;
  canonicalized: boolean;
};

/**
 * Reads one `EvaluatedValue` entry as stored in a box register (`ErgoBoxCandidate.scala:231-232`)
 * or input context extension (`ContextExtension.scala:61-62`), enforces rule 1019 (`CheckV6Type`),
 * and returns its canonical v6 wire hex (re-encoding constants, canonical type descriptors,
 * `TrueLeaf`/`FalseLeaf`, and constant `Coll[Boolean]` nodes as the JVM does before hashing).
 */
export function readEvaluatedValue(reader: SigmaByteReader): EvaluatedValueResult {
  const depth = nestedDepth;
  if (depth >= MAX_DEPTH) {
    throw new Error("Parsing error: max depth exceeded.");
  }
  if (reader.isEmpty) {
    throw new Error("Empty constant bytes.");
  }

  const start = reader.cursor;
  const tag = reader.readByte();

  if (tag <= LAST_CONSTANT_CODE) {
    const constant = readConstantExpr(reader, start, tag, depth);
    assertNoV6OnlyType(constant.type);
    return {
      hex: hex.encode(constant.bytes),
      canonicalized: constant.canonicalized
    };
  }

  let parsed: ParsedExpr;
  switch (tag) {
    case OpCodes.TRUE:
      parsed = { bytes: TRUE_CONSTANT_BYTES, type: descriptors.bool, canonicalized: true };
      break;
    case OpCodes.FALSE:
      parsed = { bytes: FALSE_CONSTANT_BYTES, type: descriptors.bool, canonicalized: true };
      break;
    case OpCodes.GROUP_GENERATOR:
      parsed = {
        bytes: reader.bytes.subarray(start, reader.cursor),
        type: descriptors.groupElement,
        canonicalized: false
      };
      break;
    case OpCodes.COLL_OF_BOOL_CONST:
      parsed = parseBoolConstColl(reader, start);
      break;
    case OpCodes.COLL:
      parsed = parseConcreteColl(reader, start, depth);
      assertNoV6OnlyType(parsed.type);
      break;
    case OpCodes.TUPLE:
      parsed = parseTuple(reader, start, depth);
      assertNoV6OnlyType(parsed.type);
      break;
    default:
      throw new Error(
        `Parsing error: opcode '0x${tag.toString(16)}' is not a valid evaluated value.`
      );
  }

  return {
    hex: hex.encode(parsed.bytes),
    canonicalized: parsed.canonicalized
  };
}
