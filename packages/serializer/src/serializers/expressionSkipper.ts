import type { SigmaByteReader } from "../coders";
import { descriptors } from "../types/descriptors";
import { skipData } from "./dataSkipper";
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

const NOT_PLAIN = 0xff;

/**
 * Number of child expressions of the opcodes made only of expressions, by opcode. Most
 * expressions are found here, which is faster than going through the switch below.
 */
const CHILD_COUNT = new Uint8Array(256).fill(NOT_PLAIN);
const PLAIN_OPCODES: [count: number, opcodes: number[]][] = [
  [
    0,
    [
      OpCodes.HEIGHT,
      OpCodes.INPUTS,
      OpCodes.OUTPUTS,
      OpCodes.SELF_BOX,
      OpCodes.MINER_PUBKEY,
      OpCodes.GROUP_GENERATOR,
      OpCodes.GLOBAL,
      OpCodes.CONTEXT,
      OpCodes.TRUE,
      OpCodes.FALSE,
      OpCodes.LAST_BLOCK_UTXO_ROOT_HASH
    ]
  ],
  [
    1,
    [
      OpCodes.LONG_TO_BYTE_ARRAY,
      OpCodes.BYTE_ARRAY_TO_BIGINT,
      OpCodes.BYTE_ARRAY_TO_LONG,
      OpCodes.AND,
      OpCodes.OR,
      OpCodes.SIZE_OF,
      OpCodes.EXTRACT_AMOUNT,
      OpCodes.EXTRACT_SCRIPT_BYTES,
      OpCodes.EXTRACT_BYTES,
      OpCodes.EXTRACT_BYTES_WITH_NO_REF,
      OpCodes.EXTRACT_ID,
      OpCodes.EXTRACT_CREATION_INFO,
      OpCodes.CALC_BLAKE2B256,
      OpCodes.CALC_SHA256,
      OpCodes.PROVE_DLOG,
      OpCodes.SIGMA_PROP_BYTES,
      OpCodes.BOOL_TO_SIGMA_PROP,
      OpCodes.OPTION_GET,
      OpCodes.OPTION_IS_DEFINED,
      OpCodes.DECODE_POINT,
      OpCodes.LOGICAL_NOT,
      OpCodes.NEGATION,
      OpCodes.BIT_INVERSION,
      OpCodes.XOR_OF,
      OpCodes.SIGMA_PROP_IS_PROVEN,
      OpCodes.MOD_Q
    ]
  ],
  [
    2,
    [
      OpCodes.MINUS,
      OpCodes.PLUS,
      OpCodes.MULTIPLY,
      OpCodes.DIVISION,
      OpCodes.MODULO,
      OpCodes.MIN,
      OpCodes.MAX,
      OpCodes.BIT_OR,
      OpCodes.BIT_AND,
      OpCodes.BIT_XOR,
      OpCodes.BIT_SHIFT_RIGHT,
      OpCodes.BIT_SHIFT_LEFT,
      OpCodes.BIT_SHIFT_RIGHT_ZEROED,
      OpCodes.PLUS_MOD_Q,
      OpCodes.MINUS_MOD_Q,
      OpCodes.XOR,
      OpCodes.APPEND,
      OpCodes.EXPONENTIATE,
      OpCodes.MULTIPLY_GROUP,
      OpCodes.ATLEAST,
      OpCodes.OPTION_GET_OR_ELSE,
      OpCodes.MAP,
      OpCodes.FILTER,
      OpCodes.EXISTS,
      OpCodes.FOR_ALL
    ]
  ],
  [3, [OpCodes.IF, OpCodes.SLICE, OpCodes.SUBST_CONSTANTS, OpCodes.AVL_TREE_GET, OpCodes.FOLD]],
  [4, [OpCodes.PROVE_DIFFIE_HELLMAN_TUPLE]]
];
for (const [count, opcodes] of PLAIN_OPCODES) {
  for (const opcode of opcodes) CHILD_COUNT[opcode] = count;
}

function truncated(): never {
  throw new Error("ErgoTree parsing error: unexpected end of input");
}

function readU8(reader: SigmaByteReader): number {
  if (reader.isEmpty) truncated();
  return reader.readByte();
}

function readVlq(reader: SigmaByteReader): number {
  if (reader.isEmpty) truncated();
  return reader.readUInt();
}

export function skipBytes(reader: SigmaByteReader, count: number): void {
  if (reader.cursor + count > reader.bytes.length) truncated();
  reader.skip(count);
}

function skipType(reader: SigmaByteReader): void {
  if (reader.isEmpty) truncated();
  typeSerializer.deserialize(reader);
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
    // unit is the only type without data bytes
    if (type.code !== descriptors.unit.code && reader.isEmpty) truncated();
    skipData(type, reader);
    return;
  }

  const next = depth + 1;
  const children = CHILD_COUNT[tag];
  if (children !== NOT_PLAIN) {
    skipMany(reader, children, next);
    return;
  }

  switch (tag) {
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
