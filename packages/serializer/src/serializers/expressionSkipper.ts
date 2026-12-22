import type { SigmaByteReader } from "../coders";
import { descriptors } from "../types/descriptors";
import { dataSerializer } from "./dataSerializer";
import { LAST_CONSTANT_CODE, MethodTypeIds, OpCodes } from "./opCodes";
import { typeSerializer } from "./typeSerializer";

/** Same limit as Scala `MaxTreeDepth`. */
const MAX_DEPTH = 110;

/**
 * Methods that carry one explicit type argument after their arguments, keyed by
 * `typeId << 8 | methodId`. Source: sigma-rust `ergotree-ir/src/types/*.rs`
 * (`explicit_type_args: vec![STypeVar::t()]`).
 */
const METHODS_WITH_TYPE_ARG = new Set<number>([
  (MethodTypeIds.BOX << 8) | 7, // Box.getReg
  (MethodTypeIds.CONTEXT << 8) | 12, // Context.getVarFromInput
  (MethodTypeIds.GLOBAL << 8) | 4, // Global.deserialize
  (MethodTypeIds.GLOBAL << 8) | 5, // Global.fromBigEndianBytes
  (MethodTypeIds.GLOBAL << 8) | 10 // Global.none
]);

function truncated(): never {
  throw new Error("ErgoTree parsing error: unexpected end of input");
}

function assertInBounds(reader: SigmaByteReader): void {
  if (reader.cursor > reader.bytes.length) truncated();
}

function readU8(reader: SigmaByteReader): number {
  if (reader.isEmpty) truncated();
  return reader.readByte();
}

function readVlq(reader: SigmaByteReader): number {
  if (reader.isEmpty) truncated();
  const value = reader.readUInt();
  assertInBounds(reader);
  return value;
}

function skipBytes(reader: SigmaByteReader, count: number): void {
  if (reader.cursor + count > reader.bytes.length) truncated();
  reader.readBytes(count);
}

function skipType(reader: SigmaByteReader): void {
  if (reader.isEmpty) truncated();
  typeSerializer.deserialize(reader);
  assertInBounds(reader);
}

function skipOptional(reader: SigmaByteReader, depth: number): void {
  if (readU8(reader) !== 0) skipExpression(reader, depth);
}

function skipMany(reader: SigmaByteReader, count: number, depth: number): void {
  for (let i = 0; i < count; i++) skipExpression(reader, depth);
}

/**
 * Advances the reader past exactly one serialized ErgoTree expression, without
 * building an AST.
 *
 * Layouts follow sigma-rust `ergotree-ir` (`serialization/expr.rs::parse_with_tag`
 * and the `sigma_parse` of each `mir` node).
 *
 * @param reader Reader positioned at the expression tag.
 * @param depth Current nesting depth.
 */
export function skipExpression(reader: SigmaByteReader, depth = 0): void {
  skipTagged(reader, readU8(reader), depth);
}

function skipTagged(reader: SigmaByteReader, tag: number, depth: number): void {
  if (depth >= MAX_DEPTH) {
    throw new Error("ErgoTree parsing error: max depth exceeded");
  }

  if (tag <= LAST_CONSTANT_CODE) {
    // the tag is the first byte of the constant type
    const type = typeSerializer.deserialize(reader, tag);
    // unit is the only type without data bytes, the readers silently return zero on empty input
    if (type.code !== descriptors.unit.code && reader.isEmpty) truncated();
    dataSerializer.deserialize(type, reader);
    assertInBounds(reader);
    return;
  }

  const next = depth + 1;

  switch (tag) {
    // no payload
    case OpCodes.HEIGHT:
    case OpCodes.INPUTS:
    case OpCodes.OUTPUTS:
    case OpCodes.SELF_BOX:
    case OpCodes.MINER_PUBKEY:
    case OpCodes.GROUP_GENERATOR:
    case OpCodes.GLOBAL:
    case OpCodes.CONTEXT:
    case OpCodes.TRUE:
    case OpCodes.FALSE:
    case OpCodes.LAST_BLOCK_UTXO_ROOT_HASH:
      return;

    // VLQ id
    case OpCodes.VAL_USE:
    case OpCodes.CONSTANT_PLACEHOLDER:
      readVlq(reader);
      return;

    // relations and boolean binary operations (Scala Relation2Serializer): packed two-bool shortcut
    case OpCodes.LT:
    case OpCodes.LE:
    case OpCodes.GT:
    case OpCodes.GE:
    case OpCodes.EQ:
    case OpCodes.NEQ:
    case OpCodes.BIN_OR:
    case OpCodes.BIN_AND:
    case OpCodes.BIN_XOR: {
      const leftTag = readU8(reader);
      if (leftTag === OpCodes.COLL_OF_BOOL_CONST) {
        skipBytes(reader, 1); // two bools packed in a single byte
      } else {
        skipTagged(reader, leftTag, next);
        skipExpression(reader, next);
      }
      return;
    }

    // E, E
    // arithmetic and bit operations (Scala TwoArgumentsSerializer): plain E, E
    case OpCodes.MINUS:
    case OpCodes.PLUS:
    case OpCodes.MULTIPLY:
    case OpCodes.DIVISION:
    case OpCodes.MODULO:
    case OpCodes.MIN:
    case OpCodes.MAX:
    case OpCodes.BIT_OR:
    case OpCodes.BIT_AND:
    case OpCodes.BIT_XOR:
    case OpCodes.BIT_SHIFT_RIGHT:
    case OpCodes.BIT_SHIFT_LEFT:
    case OpCodes.BIT_SHIFT_RIGHT_ZEROED:
    case OpCodes.PLUS_MOD_Q:
    case OpCodes.MINUS_MOD_Q:
    case OpCodes.XOR:
    case OpCodes.APPEND:
    case OpCodes.EXPONENTIATE:
    case OpCodes.MULTIPLY_GROUP:
    case OpCodes.ATLEAST:
    case OpCodes.OPTION_GET_OR_ELSE:
    case OpCodes.MAP:
    case OpCodes.FILTER:
    case OpCodes.EXISTS:
    case OpCodes.FOR_ALL:
      skipMany(reader, 2, next);
      return;

    // E, E, E
    case OpCodes.IF:
    case OpCodes.SLICE:
    case OpCodes.SUBST_CONSTANTS:
    case OpCodes.AVL_TREE_GET:
    case OpCodes.FOLD:
      skipMany(reader, 3, next);
      return;

    // E, E, E, E
    case OpCodes.PROVE_DIFFIE_HELLMAN_TUPLE:
      skipMany(reader, 4, next);
      return;

    // E, E, E, Opt(E)
    case OpCodes.AVL_TREE:
      skipMany(reader, 3, next);
      skipOptional(reader, next);
      return;

    // E, E, Opt(E)
    case OpCodes.BY_INDEX:
      skipMany(reader, 2, next);
      skipOptional(reader, next);
      return;

    // single E
    case OpCodes.LONG_TO_BYTE_ARRAY:
    case OpCodes.BYTE_ARRAY_TO_BIGINT:
    case OpCodes.BYTE_ARRAY_TO_LONG:
    case OpCodes.AND:
    case OpCodes.OR:
    case OpCodes.SIZE_OF:
    case OpCodes.EXTRACT_AMOUNT:
    case OpCodes.EXTRACT_SCRIPT_BYTES:
    case OpCodes.EXTRACT_BYTES:
    case OpCodes.EXTRACT_BYTES_WITH_NO_REF:
    case OpCodes.EXTRACT_ID:
    case OpCodes.EXTRACT_CREATION_INFO:
    case OpCodes.CALC_BLAKE2B256:
    case OpCodes.CALC_SHA256:
    case OpCodes.PROVE_DLOG:
    case OpCodes.SIGMA_PROP_BYTES:
    case OpCodes.BOOL_TO_SIGMA_PROP:
    case OpCodes.OPTION_GET:
    case OpCodes.OPTION_IS_DEFINED:
    case OpCodes.DECODE_POINT:
    case OpCodes.LOGICAL_NOT:
    case OpCodes.NEGATION:
    case OpCodes.BIT_INVERSION:
    case OpCodes.XOR_OF:
    case OpCodes.SIGMA_PROP_IS_PROVEN:
    case OpCodes.MOD_Q:
      skipExpression(reader, next);
      return;

    // Vec(E)
    case OpCodes.SIGMA_AND:
    case OpCodes.SIGMA_OR:
      skipMany(reader, readVlq(reader), next);
      return;

    // vlq id, E
    case OpCodes.VAL_DEF:
      readVlq(reader);
      skipExpression(reader, next);
      return;

    // vlq id, u8 n, T x n, E
    case OpCodes.FUN_DEF: {
      readVlq(reader);
      const count = readU8(reader);
      for (let i = 0; i < count; i++) skipType(reader);
      skipExpression(reader, next);
      return;
    }

    // Vec(E), E
    case OpCodes.BLOCK_VALUE:
      skipMany(reader, readVlq(reader), next);
      skipExpression(reader, next);
      return;

    // vlq n, n x (vlq id, T), E
    case OpCodes.FUNC_VALUE: {
      const count = readVlq(reader);
      for (let i = 0; i < count; i++) {
        readVlq(reader);
        skipType(reader);
      }
      skipExpression(reader, next);
      return;
    }

    // E, Vec(E)
    case OpCodes.APPLY:
      skipExpression(reader, next);
      skipMany(reader, readVlq(reader), next);
      return;

    // vlq count, T, E x count
    case OpCodes.COLL: {
      const count = readVlq(reader);
      skipType(reader);
      skipMany(reader, count, next);
      return;
    }

    // vlq count, ceil(count / 8) bytes
    case OpCodes.COLL_OF_BOOL_CONST:
      skipBytes(reader, Math.ceil(readVlq(reader) / 8));
      return;

    // u8 count, E x count
    case OpCodes.TUPLE:
      skipMany(reader, readU8(reader), next);
      return;

    // E, u8
    case OpCodes.SELECT_FIELD:
      skipExpression(reader, next);
      readU8(reader);
      return;

    // E, T
    case OpCodes.UPCAST:
    case OpCodes.DOWNCAST:
      skipExpression(reader, next);
      skipType(reader);
      return;

    // E, u8, T
    case OpCodes.EXTRACT_REGISTER_AS:
      skipExpression(reader, next);
      readU8(reader);
      skipType(reader);
      return;

    // u8, T
    case OpCodes.TAGGED_VARIABLE:
    case OpCodes.GET_VAR:
      readU8(reader);
      skipType(reader);
      return;

    // u8, T, Opt(E)
    case OpCodes.DESERIALIZE_REGISTER:
      readU8(reader);
      skipType(reader);
      skipOptional(reader, next);
      return;

    // T, u8
    case OpCodes.DESERIALIZE_CONTEXT:
      skipType(reader);
      readU8(reader);
      return;

    // u8 typeId, u8 methodId, E
    case OpCodes.PROPERTY_CALL:
      readU8(reader);
      readU8(reader);
      skipExpression(reader, next);
      return;

    // u8 typeId, u8 methodId, E, Vec(E), T x explicit type args
    case OpCodes.METHOD_CALL: {
      const typeId = readU8(reader);
      const methodId = readU8(reader);
      skipExpression(reader, next);
      skipMany(reader, readVlq(reader), next);
      if (METHODS_WITH_TYPE_ARG.has((typeId << 8) | methodId)) skipType(reader);
      return;
    }

    default:
      throw new Error(
        `ErgoTree parsing error: unsupported opcode 0x${tag.toString(16).padStart(2, "0")}`
      );
  }
}
