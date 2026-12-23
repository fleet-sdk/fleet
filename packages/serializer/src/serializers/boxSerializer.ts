import { byteSizeOf, ensureBigInt, isDefined, isUndefined } from "@fleet-sdk/common";
import type {
  Amount,
  Box,
  BoxCandidate,
  NonMandatoryRegisters,
  TokenAmount
} from "@fleet-sdk/common";
import { blake2b256, hex } from "@fleet-sdk/crypto";
import { SigmaByteReader, SigmaByteWriter, estimateVLQSize } from "../coders";
import { SConstant } from "../sigmaConstant";
import type { ByteInput } from "../types/constructors";
import { readErgoTree } from "./ergoTreeSerializer";

const MAX_UINT16_VALUE = 65535;

export function serializeBox(
  box: Box<Amount> | BoxCandidate<Amount>,
  writer = new SigmaByteWriter(4_096),
  distinctTokenIds?: string[]
): SigmaByteWriter {
  writer.writeBigUInt(ensureBigInt(box.value)).writeHex(box.ergoTree).writeUInt(box.creationHeight);

  writeTokens(writer, box.assets, distinctTokenIds);
  writeRegisters(writer, box.additionalRegisters);

  if (isDefined(distinctTokenIds)) return writer;
  if (!isBox(box)) throw new Error("Invalid box type.");
  return writer.writeHex(box.transactionId).writeUInt(box.index);
}

/**
 * Computes the ID of a box, which is the Blake2b-256 hash of its serialized bytes.
 * The `boxId` property of the given box is ignored.
 * @returns the hex-encoded box ID.
 */
export function computeBoxId(box: Box<Amount>): string {
  return hex.encode(blake2b256(serializeBox(box).toBytes()));
}

function isBox<T extends Amount>(box: Box<Amount> | BoxCandidate<Amount>): box is Box<T> {
  const castedBox = box as Box<T>;
  return isDefined(castedBox.transactionId) && isDefined(castedBox.index);
}

function writeTokens(
  writer: SigmaByteWriter,
  tokens: TokenAmount<Amount>[],
  tokenIds?: string[]
): void {
  if (tokenIds) {
    writer.writeU8PrefixedArray(tokens, (w, token) =>
      w.writeUInt(tokenIds.indexOf(token.tokenId)).writeBigUInt(ensureBigInt(token.amount))
    );
  } else {
    writer.writeU8PrefixedArray(tokens, (w, token) =>
      w.writeHex(token.tokenId).writeBigUInt(ensureBigInt(token.amount))
    );
  }
}

const REGISTER_KEYS: readonly (keyof NonMandatoryRegisters)[] = [
  "R4",
  "R5",
  "R6",
  "R7",
  "R8",
  "R9"
];
const REGISTER_KEY_SET: ReadonlySet<string> = new Set(REGISTER_KEYS);

function extractPackedRegisters(registers: NonMandatoryRegisters): string[] {
  for (const key in registers) {
    if (!REGISTER_KEY_SET.has(key) && registers[key as keyof NonMandatoryRegisters]) {
      throw new Error(`Unexpected additional register key: ${key}.`);
    }
  }

  const values: string[] = [];
  let sawMissing = false;

  for (const key of REGISTER_KEYS) {
    const value = registers[key];
    if (!value) {
      sawMissing = true;
      continue;
    }
    if (sawMissing) {
      throw new Error(`Additional registers must be densely packed without gaps before ${key}.`);
    }

    values.push(value);
  }

  return values;
}

function writeRegisters(writer: SigmaByteWriter, registers: NonMandatoryRegisters): void {
  writer.writeU8PrefixedArray(extractPackedRegisters(registers), (w, value) => w.writeHex(value));
}

/**
 * Estimates the byte size a box.
 * @returns byte size of the box.
 */
export function estimateBoxSize(
  box: Box<Amount> | BoxCandidate<Amount>,
  withValue?: Amount
): number {
  if (isUndefined(box.creationHeight)) {
    throw new Error("Box size estimation error: creation height is undefined.");
  }

  let size = 0;

  size += estimateVLQSize(isDefined(withValue) ? withValue : box.value);
  size += byteSizeOf(box.ergoTree);
  size += estimateVLQSize(box.creationHeight);

  size += 1; // token count is encoded as a single unsigned byte (UByte)
  for (const asset of box.assets) {
    size += byteSizeOf(asset.tokenId) + estimateVLQSize(asset.amount);
  }

  const registers = extractPackedRegisters(box.additionalRegisters);
  for (const register of registers) {
    size += byteSizeOf(register);
  }

  size += 1; // non-mandatory register count is encoded as a single unsigned byte (UByte)
  size += 32; // transaction id (BLAKE2b 256 hash)
  size += estimateVLQSize(isBox(box) ? box.index : MAX_UINT16_VALUE);

  return size;
}

/**
 * Deserializes a box embedded in a transaction.
 *
 * It efficiently calculates the box ID by accumulating the serialized data during
 * deserialization and applying blake2b256 hashing, avoiding redundant serialization
 * operations.
 *
 * @param reader - SigmaByteReader containing the serialized box data
 * @param distinctTokenIds - Array of TokenIDs referenced in the parent transaction
 * @param transactionId - ID of the transaction containing this box
 * @param index - Index position of the box in the transaction outputs
 * @returns A fully deserialized Box with all properties including boxId
 */
export function deserializeEmbeddedBox(
  reader: SigmaByteReader,
  distinctTokenIds: string[],
  transactionId: string,
  index: number
): Box<bigint> {
  // SigmaByteReader moves the cursor on read, so we need to save the current position to
  // track read bytes.
  let begin = reader.cursor;

  const value = reader.readBigUInt();
  const ergoTree = hex.encode(readErgoTree(reader));
  const creationHeight = reader.readUInt();

  // Calculating the BoxID needs the full box data, so to avoid serialization road-trips,
  // we will accumulate the the box data in a SigmaByteWriter and then calculate the hash
  // from the its bytes.
  const boxIdWriter = new SigmaByteWriter(4_096) // max size of a box
    .writeBytes(reader.bytes.subarray(begin, reader.cursor)); // copy the bytes read so far

  const assets = readTokens(reader, distinctTokenIds);

  // TokenIDs need to be written in the full box writer (token count is UByte)
  boxIdWriter.writeU8PrefixedArray(assets, (w, asset) =>
    w.writeHex(asset.tokenId).writeBigUInt(asset.amount)
  );

  begin = reader.cursor; // save the current cursor position again to track the registers bytes
  const additionalRegisters = readRegisters(reader);

  boxIdWriter
    .writeBytes(reader.bytes.subarray(begin, reader.cursor)) // write the registers
    .writeHex(transactionId)
    .writeUInt(index);

  return {
    boxId: hex.encode(blake2b256(boxIdWriter.toBytes())),
    value,
    ergoTree,
    creationHeight,
    assets,
    additionalRegisters,
    transactionId,
    index
  };
}

export function deserializeBox(
  input: ByteInput | SigmaByteReader
): BoxCandidate<bigint> | Box<bigint> {
  const reader = input instanceof SigmaByteReader ? input : new SigmaByteReader(input);
  const begin = reader.cursor; // save the current cursor position to track the read bytes

  const box: Box<bigint> = {
    boxId: "", // placeholder, will be calculated later
    value: reader.readBigUInt(),
    ergoTree: hex.encode(readErgoTree(reader)),
    creationHeight: reader.readUInt(),
    assets: readTokens(reader),
    additionalRegisters: readRegisters(reader),
    transactionId: hex.encode(reader.readBytes(32)),
    index: reader.readUInt()
  };

  box.boxId = hex.encode(blake2b256(reader.bytes.subarray(begin, reader.cursor)));
  return box;
}

function readTokens(reader: SigmaByteReader, tokenIds?: string[]): TokenAmount<bigint>[] {
  return reader.readU8PrefixedArray((r) => ({
    tokenId: tokenIds ? tokenIds[r.readUInt()] : hex.encode(r.readBytes(32)),
    amount: r.readBigUInt()
  }));
}

function readRegisters(reader: SigmaByteReader): NonMandatoryRegisters {
  const registers: NonMandatoryRegisters = {};
  const count = reader.readByte();
  if (count > REGISTER_KEYS.length) {
    throw new Error(`Box register count ${count} exceeds maximum ${REGISTER_KEYS.length}.`);
  }

  for (let i = 0; i < count; i++) {
    // const key = reader.readByte();
    const value = SConstant.from(reader).toHex();
    registers[REGISTER_KEYS[i]] = value;
  }

  return registers;
}
