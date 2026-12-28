import type { SigmaByteReader } from "../coders";
import { type SCollType, type STupleType, type SType } from "../types";
import { descriptors } from "../types/descriptors";
import {
  GROUP_ELEMENT_LENGTH,
  PROVE_DLOG_OP,
  collItemResolvable,
  skipSigmaBoolean
} from "./dataSerializer";
import { readErgoTree } from "./ergoTreeSerializer";
import { assertRegisterType, readEvaluatedValue } from "./evaluatedValue";
import { LAST_CONSTANT_CODE } from "./opCodes";
import { typeSerializer } from "./typeSerializer";

const AVL_TREE_DIGEST_LENGTH = 33;
const HASH_LENGTH = 32;
const MAX_BIG_INT_LENGTH = 32;
const MAX_REGISTERS = 6;

/** Advances the reader past exactly one constant, type included. */
export function skipConstant(reader: SigmaByteReader): void {
  skipData(typeSerializer.deserialize(reader), reader);
}

/**
 * Advances the reader past the data of a constant without building its value.
 *
 * It must consume the same bytes as `dataSerializer.deserialize`, for the types supported there.
 * Strings are only supported here, as they are internal to ErgoTrees, and are not validated.
 *
 * @param resolvable Types already known to be valid as collection items.
 */
export function skipData(type: SType, reader: SigmaByteReader, resolvable?: WeakSet<SType>): void {
  switch (type.code) {
    case descriptors.unit.code:
      return;
    case descriptors.bool.code:
    case descriptors.byte.code:
      reader.skip(1);
      return;
    case descriptors.short.code:
    case descriptors.int.code:
    case descriptors.long.code:
      skipBigVLQ(reader);
      return;
    case descriptors.bigInt.code: {
      const length = reader.readUInt();
      if (length === 0 || length > MAX_BIG_INT_LENGTH) {
        throw new RangeError(`Invalid BigInt length: ${length} bytes.`);
      }

      reader.skip(length);
      return;
    }
    case descriptors.groupElement.code:
      reader.skip(GROUP_ELEMENT_LENGTH);
      return;
    case descriptors.sigmaProp.code: {
      const op = reader.readByte();
      if (op === PROVE_DLOG_OP) reader.skip(GROUP_ELEMENT_LENGTH);
      else skipSigmaBoolean(reader, op);
      return;
    }
    case descriptors.string.code:
      reader.skip(reader.readUInt());
      return;
    case descriptors.coll.code:
      skipColl((type as SCollType).elementsType, reader, resolvable);
      return;
    case descriptors.tuple.code:
      for (const item of (type as STupleType).elementsType) skipData(item, reader, resolvable);
      return;
    case descriptors.box.code:
      skipBox(reader);
      return;
    case descriptors.avlTree.code:
      reader.skip(AVL_TREE_DIGEST_LENGTH + 1); // digest and flags
      reader.readUInt(); // key length
      if (reader.readByte() !== 0) reader.readUInt(); // value length
      return;
  }

  throw new Error(`Parsing error: '0x${type.code.toString(16)}' type not implemented.`);
}

function skipColl(
  itemType: SType,
  reader: SigmaByteReader,
  resolvable: WeakSet<SType> = new WeakSet()
): void {
  const length = reader.readUInt();

  switch (itemType.code) {
    case descriptors.bool.code:
      reader.skip(Math.ceil(length / 8));
      return;
    case descriptors.byte.code:
      reader.skip(length);
      return;
    case descriptors.groupElement.code:
      reader.skip(length * GROUP_ELEMENT_LENGTH);
      return;
    case descriptors.unit.code:
      return;
  }

  if (!collItemResolvable(itemType, resolvable)) {
    throw new Error(`Parsing error: Coll element type '${itemType.toString()}' is not resolvable.`);
  }

  for (let i = 0; i < length; i++) skipData(itemType, reader, resolvable);
}

function skipBox(reader: SigmaByteReader): void {
  skipBigVLQ(reader); // value
  readErgoTree(reader);
  reader.readUInt(); // creation height

  const tokens = reader.readByte();
  for (let i = 0; i < tokens; i++) {
    reader.skip(HASH_LENGTH);
    skipBigVLQ(reader);
  }

  const registers = reader.readByte();
  if (registers > MAX_REGISTERS) {
    throw new Error(`Box register count ${registers} exceeds maximum ${MAX_REGISTERS}.`);
  }
  for (let i = 0; i < registers; i++) skipRegister(reader);

  reader.skip(HASH_LENGTH); // transaction id
  reader.readUInt(); // index
}

/**
 * Advances past one register of a box constant. Constants are skipped rather than built, as
 * `dataSerializer` cannot build all the types the JVM accepts there (`SString`).
 */
function skipRegister(reader: SigmaByteReader): void {
  if (reader.bytes[reader.cursor] > LAST_CONSTANT_CODE) {
    readEvaluatedValue(reader);
    return;
  }

  const type = typeSerializer.deserialize(reader);
  assertRegisterType(type);
  skipData(type, reader);
}

/** Same limits as `readBigVLQ`: at most 10 bytes, for a value of up to 64 bits. */
function skipBigVLQ(reader: SigmaByteReader): void {
  for (let i = 0; i < 9; i++) {
    if (reader.readByte() < 0x80) return;
  }

  // the 10th byte can only hold the highest bit
  if (reader.readByte() > 1) {
    throw new RangeError("Value is out of range for an unsigned 64-bit integer");
  }
}
