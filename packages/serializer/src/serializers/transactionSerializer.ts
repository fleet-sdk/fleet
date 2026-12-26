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
import {
  parseExtensionExpression,
  type ParsedExtensionExpression,
  stripUpcastForVersion
} from "./extensionExpression";
import { LAST_CONSTANT_CODE } from "./opCodes";

type Nullish<T> = T | null | undefined;
type Input = UnsignedInput | SignedInput;
type Transaction = UnsignedTransaction | SignedTransaction;

export type SerializeTransactionOptions = {
  /** ErgoTree version of the transaction. Below version 3, each context-extension value is
   * written with sigma-state's Upcast-over-Constant strip applied; version 3+ writes it as-is. */
  ergoTreeVersion?: number;
};

export function serializeTransaction(
  transaction: Transaction,
  options?: SerializeTransactionOptions
): SigmaByteWriter {
  const tokenIds = getDistinctTokenIds(transaction.outputs);
  const ergoTreeVersion = options?.ergoTreeVersion;

  return new SigmaByteWriter(100_000)
    .writeArray<Input>(transaction.inputs, (w, input) => writeInput(w, input, ergoTreeVersion))
    .writeArray(transaction.dataInputs, (w, dataInput) => w.writeHex(dataInput.boxId))
    .writeArray(tokenIds, (w, tokenId) => w.writeHex(tokenId))
    .writeArray(transaction.outputs, (w, output) => serializeBox(output, w, tokenIds));
}

function writeInput(writer: SigmaByteWriter, input: Input, ergoTreeVersion?: number): void {
  if (isSignedInput(input)) {
    writeSignedInput(writer, input, ergoTreeVersion);
    return;
  }

  writeUnsignedInput(writer, input, ergoTreeVersion);
}

function writeSignedInput(
  writer: SigmaByteWriter,
  input: SignedInput,
  ergoTreeVersion?: number
): void {
  writer.writeHex(input.boxId);
  writeProof(writer, input.spendingProof?.proofBytes);
  writeExtension(writer, input.spendingProof?.extension, ergoTreeVersion);
}

function writeUnsignedInput(
  writer: SigmaByteWriter,
  input: UnsignedInput,
  ergoTreeVersion?: number
): void {
  writer.writeHex(input.boxId);
  writeProof(writer, null);
  writeExtension(writer, input.extension, ergoTreeVersion);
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
  extension: Nullish<Record<string, string | undefined>>,
  ergoTreeVersion?: number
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

  writer.writeU8PrefixedArray(values, (w, [id, value]) =>
    w.write(id).writeHex(stripUpcastForVersion(value, ergoTreeVersion))
  );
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
  /** ErgoTree version of the transaction. When set, expression-framed context-extension
   * values are parsed as expressions and the id hashes the below-v3 Upcast-stripped form;
   * when absent, parsing is version-agnostic. */
  ergoTreeVersion?: number;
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
  const ergoTreeVersion = options?.ergoTreeVersion;
  const rawInputs = reader.readArray((r) => readRawInput(r, ergoTreeVersion));
  const signed = options?.signed ?? rawInputs.some((input) => input.proofBytes !== "");
  const inputs = rawInputs.map((input) => {
    const { boxId, proofBytes } = input;
    const extension = Object.fromEntries(input.extension);
    return signed ? { boxId, spendingProof: { proofBytes, extension } } : { boxId, extension };
  });

  // The id is computed over the unsigned transaction, i.e. with empty proofs
  const unsignedBytes = new SigmaByteWriter(reader.bytes.length)
    .writeArray(rawInputs, (w, input) =>
      w
        .writeHex(input.boxId)
        .write(0)
        .writeU8PrefixedArray([...input.extension], (w, [key, value]) =>
          w.write(key).writeHex(stripUpcastForVersion(value, ergoTreeVersion))
        )
    )
    .writeBytes(reader.bytes.subarray(reader.cursor))
    .toBytes();
  const id = hex.encode(blake2b256(unsignedBytes));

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
  } as Transaction;
}

type RawInput = {
  boxId: string;
  proofBytes: string;
  extension: Map<number, string>;
  /** Parsed shapes of expression-framed values; present only when the parser ran. */
  expressions?: Map<number, ParsedExtensionExpression>;
};

function readRawInput(reader: SigmaByteReader, ergoTreeVersion?: number): RawInput {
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
  let expressions: Map<number, ParsedExtensionExpression> | undefined;
  for (let i = 0; i < extensionLength; i++) {
    const key = reader.readI8();
    if (key < 0) {
      throw new Error(`Negative id of context extension variable: ${key}.`);
    }
    if (ergoTreeVersion !== undefined && reader.bytes[reader.cursor] > LAST_CONSTANT_CODE) {
      let expression: ParsedExtensionExpression;
      try {
        expression = parseExtensionExpression(reader, ergoTreeVersion);
      } catch (err) {
        throw new Error(`Parsing error: ${(err as Error).message}`);
      }
      extension.set(key, expression.bytes);
      (expressions ??= new Map()).set(key, expression);
    } else {
      extension.set(key, SConstant.from(reader).toHex());
    }
  }

  return { boxId, proofBytes, extension, ...(expressions ? { expressions } : {}) };
}
