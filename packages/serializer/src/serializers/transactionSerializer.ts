import type {
  Amount,
  BoxCandidate,
  SignedInput,
  SignedTransaction,
  UnsignedInput,
  UnsignedTransaction
} from "@fleet-sdk/common";
import { blake2b256, hex } from "@fleet-sdk/crypto";
import { SigmaByteReader, SigmaByteWriter } from "../coders";
import { SConstant } from "../sigmaConstant";
import type { ByteInput } from "../types/constructors";
import { deserializeEmbeddedBox, serializeBox } from "./boxSerializer";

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

export function deserializeTransaction<T extends Transaction>(input: ByteInput): T {
  const reader = new SigmaByteReader(input);
  const unsignedWriter = new SigmaByteWriter(reader.bytes.length);

  const inputCount = reader.readUInt();
  unsignedWriter.writeUInt(inputCount);

  const parsedInputs: Array<{
    boxId: string;
    proofBytes: string | null;
    extension: Record<string, string>;
  }> = new Array(inputCount);
  let hasAnyProof = false;

  for (let i = 0; i < inputCount; i++) {
    const parsed = readRawInput(reader, unsignedWriter);
    if (parsed.proofBytes !== null) hasAnyProof = true;
    parsedInputs[i] = parsed;
  }

  const inputs: Array<SignedInput | UnsignedInput> = parsedInputs.map((p) =>
    hasAnyProof
      ? {
          boxId: p.boxId,
          spendingProof: { proofBytes: p.proofBytes ?? "", extension: p.extension }
        }
      : { boxId: p.boxId, extension: p.extension }
  );

  unsignedWriter.writeBytes(reader.bytes.subarray(reader.cursor));
  const id = hex.encode(blake2b256(unsignedWriter.toBytes()));
  const dataInputs = reader.readArray((r) => ({ boxId: hex.encode(r.readBytes(32)) }));
  const tokenIds = reader.readArray((r) => hex.encode(r.readBytes(32)));
  const outputs = reader.readArray((r, i) => deserializeEmbeddedBox(r, tokenIds, id, i));
  if (!reader.isEmpty) {
    throw new Error("Unexpected trailing bytes after transaction.");
  }

  return {
    id,
    inputs,
    dataInputs,
    outputs
  } as T;
}

function readRawInput(
  reader: SigmaByteReader,
  unsignedWriter: SigmaByteWriter
): { boxId: string; proofBytes: string | null; extension: Record<string, string> } {
  const boxIdBytes = reader.readBytes(32);
  const boxId = hex.encode(boxIdBytes);

  const proofLength = reader.readUInt();
  const proofBytes = proofLength > 0 ? hex.encode(reader.readBytes(proofLength)) : null;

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
    extension.set(key, SConstant.from(reader).toHex());
  }

  unsignedWriter
    .writeBytes(boxIdBytes)
    .write(0)
    .writeU8PrefixedArray([...extension], (w, [key, value]) => w.write(key).writeHex(value));

  return { boxId, proofBytes, extension: Object.fromEntries(extension) };
}
