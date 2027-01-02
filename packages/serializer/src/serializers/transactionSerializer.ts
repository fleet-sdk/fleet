import type {
  Amount,
  BoxCandidate,
  SignedInput,
  SignedTransaction,
  UnsignedInput,
  UnsignedTransaction
} from "@fleet-sdk/common";
import { blake2b256, hex } from "@fleet-sdk/crypto";
import { SigmaByteReader, SigmaByteWriter, estimateVLQSize } from "../coders";
import type { ByteInput } from "../types/constructors";
import { finalizeEmbeddedBox, readEmbeddedBoxCandidate, serializeBox } from "./boxSerializer";
import { readEvaluatedValue } from "./evaluatedValue";

type Nullish<T> = T | null | undefined;
type Input = UnsignedInput | SignedInput;
type Transaction = UnsignedTransaction | SignedTransaction;

export function serializeTransaction(transaction: Transaction): SigmaByteWriter {
  const tokenIds = getDistinctTokenIds(transaction.outputs);

  return new SigmaByteWriter(100_000)
    .writeArray<Input>(transaction.inputs, (w, input) => writeInput(w, input))
    .writeArray(transaction.dataInputs, (w, dataInput) => w.writeHex(dataInput.boxId))
    .writeArray(tokenIds, (w, tokenId) => w.writeHex(tokenId))
    .writeArray(transaction.outputs, (w, output) => serializeBox(output, w, tokenIds));
}

function writeInput(writer: SigmaByteWriter, input: Input): void {
  if (isSignedInput(input)) {
    writeSignedInput(writer, input);
    return;
  }

  writeUnsignedInput(writer, input);
}

function writeSignedInput(writer: SigmaByteWriter, input: SignedInput): void {
  writer.writeHex(input.boxId);
  writeProof(writer, input.spendingProof?.proofBytes);
  writeExtension(writer, input.spendingProof?.extension);
}

function writeUnsignedInput(writer: SigmaByteWriter, input: UnsignedInput): void {
  writer.writeHex(input.boxId);
  writeProof(writer, null);
  writeExtension(writer, input.extension);
}

function isSignedInput(input: Input): input is SignedInput {
  return (input as SignedInput).spendingProof !== undefined;
}

function writeProof(writer: SigmaByteWriter, proof: Nullish<string>): void {
  if (!proof) {
    writer.write(0);
    return;
  }

  const bytes = hex.decode(proof);
  writer.writeUInt(bytes.length).writeBytes(bytes);
}

function writeExtension(
  writer: SigmaByteWriter,
  extension: Nullish<Record<string, string | undefined>>
): void {
  if (!extension) {
    writer.write(0);
    return;
  }

  const keys = Object.keys(extension);
  const values: [number, string][] = [];

  for (const key of keys) {
    const value = extension[key];
    if (!value) continue;

    const id = Number(key);
    if (!Number.isInteger(id) || id < 0 || id > 127) {
      throw new Error(`Invalid context extension variable id: ${key}.`);
    }

    values.push([id, value]);
  }

  if (values.length > 127) {
    throw new Error(`Context extension entry count ${values.length} exceeds maximum 127.`);
  }

  writer.writeU8PrefixedArray(values, (w, [id, value]) => w.write(id).writeHex(value));
}

function getDistinctTokenIds(outputs: readonly BoxCandidate<Amount>[]) {
  const tokenIds = new Set<string>();
  outputs.flatMap((output) => output.assets.map((asset) => tokenIds.add(asset.tokenId)));

  return Array.from(tokenIds);
}

export type DeserializeTransactionOptions = {
  /**
   * Shape of the returned inputs: `true` for signed, `false` for unsigned, dropping any proofs.
   * If omitted, inputs are signed when at least one has a proof. Set it when the transaction may
   * only spend contracts, as signed inputs without proofs are encoded just like unsigned ones.
   */
  signed?: boolean;
};

export function deserializeTransaction(
  input: ByteInput,
  options: { signed: true }
): SignedTransaction;
export function deserializeTransaction(
  input: ByteInput,
  options: { signed: false }
): UnsignedTransaction;
export function deserializeTransaction<T extends Transaction>(input: ByteInput): T;
export function deserializeTransaction(
  input: ByteInput,
  options?: DeserializeTransactionOptions
): Transaction;
export function deserializeTransaction(
  input: ByteInput,
  options?: DeserializeTransactionOptions
): Transaction {
  const reader = new SigmaByteReader(input);
  const rawInputs = reader.readArray(readRawInput);
  const signed = options?.signed ?? rawInputs.some((input) => input.proofBytes !== "");
  const inputs = rawInputs.map((input) => {
    const { boxId, proofBytes } = input;
    const extension = Object.fromEntries(input.extension);
    return signed ? { boxId, spendingProof: { proofBytes, extension } } : { boxId, extension };
  });

  const middleStart = reader.cursor;
  const dataInputs = reader.readArray((r) => ({ boxId: hex.encode(r.readBytes(32)) }));
  const tokenIds = reader.readArray((r) => hex.encode(r.readBytes(32)));
  const middleBytes = reader.bytes.subarray(middleStart, reader.cursor);
  const rawOutputs = reader.readArray((r) => readEmbeddedBoxCandidate(r, tokenIds));
  if (!reader.isEmpty) {
    throw new Error("Unexpected trailing bytes after transaction.");
  }

  // The id is computed over the unsigned transaction (empty proofs) using canonicalized
  // extension and output register bytes.
  let unsignedSize =
    estimateVLQSize(rawInputs.length) + middleBytes.length + estimateVLQSize(rawOutputs.length);
  for (const rawInput of rawInputs) {
    unsignedSize += 32 + 1 + 1;
    for (const value of rawInput.extension.values()) {
      unsignedSize += 1 + value.length / 2;
    }
  }
  for (const out of rawOutputs) {
    unsignedSize += out.canonicalEmbeddedBytes.length;
  }

  const unsignedBytes = new SigmaByteWriter(unsignedSize)
    .writeArray(rawInputs, (w, input) =>
      w
        .writeHex(input.boxId)
        .write(0)
        .writeU8PrefixedArray([...input.extension], (w, [key, value]) =>
          w.write(key).writeHex(value)
        )
    )
    .writeBytes(middleBytes)
    .writeArray(rawOutputs, (w, out) => w.writeBytes(out.canonicalEmbeddedBytes))
    .toBytes();
  const id = hex.encode(blake2b256(unsignedBytes));

  const outputs = rawOutputs.map((out, i) => finalizeEmbeddedBox(out, id, i));

  return {
    id,
    inputs,
    dataInputs,
    outputs
  } as Transaction;
}

type RawInput = { boxId: string; proofBytes: string; extension: Map<number, string> };

function readRawInput(reader: SigmaByteReader): RawInput {
  const boxId = hex.encode(reader.readBytes(32));
  const proofBytes = hex.encode(reader.readBytes(reader.readUInt()));

  const extensionLength = reader.readI8();
  if (extensionLength < 0) {
    throw new Error(`Negative amount of context extension values: ${extensionLength}.`);
  }
  // SigmaState hashes the parsed entries: a repeated key counts once, with its last value at its
  // first position. A Map does the same and keeps wire order, while an object sorts the keys.
  // Above 4 distinct keys SigmaState uses hash map order, which is not reproduced here.
  const extension = new Map<number, string>();
  for (let i = 0; i < extensionLength; i++) {
    const key = reader.readI8();
    if (key < 0) {
      throw new Error(`Negative id of context extension variable: ${key}.`);
    }
    extension.set(key, readEvaluatedValue(reader).hex);
  }

  return { boxId, proofBytes, extension };
}
