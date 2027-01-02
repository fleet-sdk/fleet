import { assert, type Box } from "@fleet-sdk/common";
import type { SigmaByteReader, SigmaByteWriter } from "../coders";
import type { SConstant } from "../sigmaConstant";
import {
  type SCollType,
  type SFuncType,
  type SOptionType,
  type STupleType,
  type SType,
  isColl,
  isTuple
} from "../types";
import { descriptors } from "../types/descriptors";
import { type AvlTreeData, deserializeAvlTree, serializeAvlTree } from "./avlTreeSerializer";
import { deserializeBox, serializeBox } from "./boxSerializer";
import { OpCodes } from "./opCodes";

export const GROUP_ELEMENT_LENGTH = 33;
export const PROVE_DLOG_OP = OpCodes.PROVE_DLOG;
const PROVE_DH_TUPLE_OP = OpCodes.PROVE_DIFFIE_HELLMAN_TUPLE;
const CAND_OP = OpCodes.AND;
const COR_OP = OpCodes.OR;
const CTHRESHOLD_OP = OpCodes.ATLEAST;
const TRIVIAL_PROP_FALSE_OP = 0xd2;
const TRIVIAL_PROP_TRUE_OP = 0xd3;

/**
 * Checks if the bytes are an encoded group element: a compressed point, or the
 * all-zeros point at infinity. These prefixes never collide with SigmaBoolean opcodes.
 */
function isGroupElement(bytes: Uint8Array): boolean {
  return bytes.length === GROUP_ELEMENT_LENGTH && bytes[0] <= 0x03 && bytes[0] !== 0x01;
}

function isSigmaBooleanOp(op: number): boolean {
  switch (op) {
    case PROVE_DLOG_OP:
    case PROVE_DH_TUPLE_OP:
    case CAND_OP:
    case COR_OP:
    case CTHRESHOLD_OP:
    case TRIVIAL_PROP_FALSE_OP:
    case TRIVIAL_PROP_TRUE_OP:
      return true;
    default:
      return false;
  }
}

const MAX_SIGMA_BOOLEAN_DEPTH = 110;

/**
 * Advances the reader past a SigmaBoolean whose opcode was already read.
 */
export function skipSigmaBoolean(reader: SigmaByteReader, op: number, depth = 0): void {
  if (depth >= MAX_SIGMA_BOOLEAN_DEPTH) {
    throw new Error("Parsing error: max depth exceeded.");
  }

  switch (op) {
    case PROVE_DLOG_OP:
      reader.skip(GROUP_ELEMENT_LENGTH);
      break;
    case PROVE_DH_TUPLE_OP:
      reader.skip(GROUP_ELEMENT_LENGTH * 4);
      break;
    case CAND_OP:
    case COR_OP:
    case CTHRESHOLD_OP: {
      if (op === CTHRESHOLD_OP) reader.readUInt(); // k
      const count = reader.readUInt();
      for (let i = 0; i < count; i++) skipSigmaBoolean(reader, reader.readByte(), depth + 1);
      break;
    }
    case TRIVIAL_PROP_FALSE_OP:
    case TRIVIAL_PROP_TRUE_OP:
      break;
    default:
      throw new Error(`Parsing error: unexpected SigmaBoolean opcode 0x${op.toString(16)}`);
  }
}

// Mirrors the JVM stypeToRType rule (sigma-state 6.0.7, CoreDataSerializer.scala:176-183,
// Evaluation.scala:18-55): a Coll item is resolvable unless it contains a type variable
// or a 0-arg, multi-arg, or type-parameterized function type.
export function collItemResolvable(elemType: SType, cache: WeakSet<SType>): boolean {
  if (isTuple(elemType)) {
    const items = elemType.elementsType;
    // tItem: an arity-2 tuple element is fully resolved; any
    // other arity is accepted as Coll[Any] without resolution.
    return items.length !== 2 || items.every((t) => stypeResolvable(t, cache));
  }

  return stypeResolvable(elemType, cache);
}

function stypeResolvable(type: SType, cache: WeakSet<SType>): boolean {
  if (cache.has(type)) return true;

  let resolvable: boolean;
  if (type.code === descriptors.typeVar.code) {
    resolvable = false;
  } else if (isColl(type)) {
    resolvable = stypeResolvable(type.elementsType, cache);
  } else if (type.code === descriptors.option.code) {
    resolvable = stypeResolvable((type as SOptionType).elementsType, cache);
  } else if (isTuple(type)) {
    resolvable = type.elementsType.every((t) => stypeResolvable(t, cache));
  } else if (type.code === descriptors.func.code) {
    resolvable =
      (type as SFuncType).domain.length === 1 &&
      (type as SFuncType).tpeParams.length === 0 &&
      stypeResolvable((type as SFuncType).domain[0], cache) &&
      stypeResolvable((type as SFuncType).range, cache);
  } else {
    resolvable = true; // primitives and monomorphics always resolve
  }

  if (resolvable) cache.add(type);
  return resolvable;
}

function deserializeWithCache(
  type: SType,
  reader: SigmaByteReader,
  cache: WeakSet<SType>,
  depth = 0,
  onBox?: (reader: SigmaByteReader, boxDepth: number) => Box<bigint>
): unknown {
  switch (type.code) {
    case descriptors.bool.code:
      return reader.readBool();
    case descriptors.byte.code:
      return reader.readI8();
    case descriptors.short.code:
      return reader.readI16();
    case descriptors.int.code:
      return reader.readI32();
    case descriptors.long.code:
      return reader.readI64();
    case descriptors.bigInt.code:
      return reader.readI256();
    case descriptors.groupElement.code:
      return reader.readBytes(GROUP_ELEMENT_LENGTH);
    case descriptors.sigmaProp.code: {
      const start = reader.cursor;
      const op = reader.readByte();
      if (op === PROVE_DLOG_OP) {
        const point = reader.readBytes(GROUP_ELEMENT_LENGTH);
        if (!isGroupElement(point)) {
          throw new Error(
            `Parsing error: invalid group element prefix 0x${point[0].toString(16)}.`
          );
        }

        return point;
      }

      skipSigmaBoolean(reader, op);
      return reader.bytes.slice(start, reader.cursor);
    }
    case descriptors.coll.code: {
      const length = reader.readUInt();
      const embeddedType = (type as SCollType).elementsType;

      switch (embeddedType.code) {
        case descriptors.bool.code:
          return reader.readBits(length);
        case descriptors.byte.code:
          return reader.readBytes(length);
        default: {
          if (!collItemResolvable(embeddedType, cache)) {
            throw new Error(
              `Parsing error: Coll element type '${embeddedType.toString()}' is not resolvable.`
            );
          }

          const elements = new Array(length);
          for (let i = 0; i < length; i++) {
            elements[i] = deserializeWithCache(embeddedType, reader, cache, depth + 1, onBox);
          }

          return elements;
        }
      }
    }
    case descriptors.tuple.code: {
      return (type as STupleType).elementsType.map((t) =>
        deserializeWithCache(t, reader, cache, depth + 1, onBox)
      );
    }
    case descriptors.unit.code:
      return undefined;
    case descriptors.box.code:
      return onBox ? onBox(reader, depth + 1) : deserializeBox(reader);
    case descriptors.avlTree.code:
      return deserializeAvlTree(reader);
  }

  throw new Error(`Parsing error: '0x${type.code.toString(16)}' type not implemented.`);
}

export const dataSerializer = {
  serialize(data: unknown, type: SType, writer: SigmaByteWriter): SigmaByteWriter {
    if (type.embeddable) {
      switch (type.code) {
        case descriptors.bool.code:
          return writer.writeBool(data as boolean);
        case descriptors.byte.code:
          return writer.writeI8(data as number);
        case descriptors.short.code:
          return writer.writeI16(data as number);
        case descriptors.int.code:
          return writer.writeI32(data as number);
        case descriptors.long.code:
          return writer.writeI64(data as bigint);
        case descriptors.bigInt.code:
          return writer.writeI256(data as bigint);
        case descriptors.groupElement.code:
          return writer.writeBytes(data as Uint8Array);
        case descriptors.sigmaProp.code: {
          if (data instanceof Uint8Array) {
            // `deserialize` unwraps ProveDlog to its group element, and keeps
            // any other proposition as raw bytes, opcode included.
            if (isGroupElement(data)) return writer.write(PROVE_DLOG_OP).writeBytes(data);
            if (isSigmaBooleanOp(data[0])) return writer.writeBytes(data);

            throw Error("Serialization error: SigmaProp operation not implemented.");
          }

          const node = data as SConstant<Uint8Array> | undefined;
          if (node?.type === descriptors.groupElement) {
            writer.write(PROVE_DLOG_OP);
            return dataSerializer.serialize(node.data, node.type, writer);
          }

          throw Error("Serialization error: SigmaProp operation not implemented.");
        }
      }
    }

    if (isColl(type)) {
      if (type.elementsType.code === descriptors.byte.code) {
        assert(
          data instanceof Uint8Array,
          `SColl[Byte] expected an UInt8Array, got ${typeof data}.`
        );
      } else {
        assert(Array.isArray(data), `SColl expected an array, got ${typeof data}.`);
      }

      writer.writeUInt(data.length);
      switch (type.elementsType.code) {
        case descriptors.bool.code: {
          return writer.writeBits(data as boolean[]);
        }
        case descriptors.byte.code: {
          return writer.writeBytes(data as Uint8Array);
        }
        default: {
          for (let i = 0; i < data.length; i++) {
            dataSerializer.serialize(data[i], type.elementsType, writer);
          }

          return writer;
        }
      }
    }

    if (isTuple(type)) {
      assert(
        Array.isArray(data),
        `STupleType serialization expected an array, got ${typeof data}.`
      );

      const len = type.elementsType.length;
      for (let i = 0; i < len; i++) {
        dataSerializer.serialize(data[i], type.elementsType[i], writer);
      }

      return writer;
    }

    if (type.code === descriptors.unit.code) return writer;
    if (type.code === descriptors.box.code) return serializeBox(data as Box, writer);
    if (type.code === descriptors.avlTree.code) {
      return serializeAvlTree(data as AvlTreeData, writer);
    }

    throw Error(`Serialization error: '0x${type.code.toString(16)}' type not implemented.`);
  },

  deserialize(type: SType, reader: SigmaByteReader): unknown {
    return deserializeWithCache(type, reader, new WeakSet());
  }
};

/** Internal helper used by `readEvaluatedValue` to pass exact per-branch depth into nested `SBox` registers. */
export function deserializeConstantData(
  type: SType,
  reader: SigmaByteReader,
  depth: number,
  onBox: (reader: SigmaByteReader, boxDepth: number) => Box<bigint>
): unknown {
  return deserializeWithCache(type, reader, new WeakSet(), depth, onBox);
}
