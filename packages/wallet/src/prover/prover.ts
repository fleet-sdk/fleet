import {
  type Base58String,
  type Box,
  type BoxCandidate,
  type EIP12UnsignedInput,
  type EIP12UnsignedTransaction,
  type SignedInput,
  type SignedTransaction,
  type UnsignedTransaction as PlainUnsignedTransaction,
  isHex,
  some
} from "@fleet-sdk/common";
import { ErgoBox, ErgoMessage, type ErgoUnsignedTransaction } from "@fleet-sdk/core";
import { type ByteInput, blake2b256, ensureBytes, hex } from "@fleet-sdk/crypto";
import { serializeBox, serializeTransaction } from "@fleet-sdk/serializer";
import type { ErgoHDKey } from "../ergoHDKey";
import { sign, verify } from "./proveDLogProtocol";

export type UnsignedTransaction = EIP12UnsignedTransaction | ErgoUnsignedTransaction;
/**
 * Index entries assign the DLog secret explicitly after script reduction. Array lookup supports P2PK.
 * Use `null` for inputs that need no proof, they are left with empty `proofBytes`.
 */
export type KeyMap = Record<number, ErgoHDKey | null> & { _?: ErgoHDKey[] };

export type Message =
  | SignedTransaction
  | ErgoUnsignedTransaction
  | UnsignedTransaction
  | PlainUnsignedTransaction
  | ErgoMessage
  | ByteInput
  | Base58String;

export interface ISigmaProver {
  /**
   * Signs all inputs of a transaction.
   * @throws if the contents of any input or data input don't match its `boxId`
   */
  signTransaction(unsignedTx: UnsignedTransaction, keys: ErgoHDKey[]): SignedTransaction;

  /**
   * Signs a single input of a transaction.
   * @param unsignedTx - transaction containing the input to be signed
   * @param inputIndex - zero-based index of the input in the transaction
   * @param key - key used to sign the input, it is not checked against the input's script
   * @throws if there is no input at `inputIndex` or if `key` has no private key
   * @throws if the contents of any input or data input don't match its `boxId`
   */
  signInput(unsignedTx: UnsignedTransaction, inputIndex: number, key: ErgoHDKey): SignedInput;
  signMessage(message: ErgoMessage, key: ErgoHDKey): Uint8Array;
  verify(message: Message, proof: Uint8Array, publicKey: ErgoHDKey | Uint8Array): boolean;
}

export class Prover implements ISigmaProver {
  signTransaction(message: UnsignedTransaction, keys: ErgoHDKey[] | KeyMap): SignedTransaction {
    const getKeyFor = buildKeyMapper(keys);
    const txData = flattenTransactionObject(message);
    validateInputs(txData);

    const txBytes = serializeTransaction(txData).toBytes();
    const txId = hex.encode(blake2b256(txBytes));

    return {
      id: txId,
      inputs: txData.inputs.map((input, index) =>
        proveInput(input, txBytes, getKeyFor(input, index))
      ),
      dataInputs: txData.dataInputs.map((x) => ({ boxId: x.boxId })),
      outputs: txData.outputs.map(mapOutput(txId))
    };
  }

  signInput(message: UnsignedTransaction, inputIndex: number, key: ErgoHDKey): SignedInput {
    const txData = flattenTransactionObject(message);
    const input = txData.inputs[inputIndex];
    if (!input) throw new Error(`Input ${inputIndex} not found in the transaction`);
    validateInputs(txData);

    return proveInput(input, serializeTransaction(txData).toBytes(), key);
  }

  signMessage(message: ErgoMessage, key: ErgoHDKey): Uint8Array {
    return generateProof(message.serialize().toBytes(), key);
  }

  verify(message: Message, proof: ByteInput, publicKey: ErgoHDKey | Uint8Array): boolean {
    let bytes: Uint8Array;

    if (typeof message === "string") {
      bytes = isHex(message)
        ? hex.decode(message)
        : ErgoMessage.decode(message).serialize().toBytes();
    } else if (message instanceof Uint8Array) {
      bytes = message;
    } else if (isErgoMessage(message)) {
      bytes = message.serialize().toBytes();
    } else if (isErgoUnsignedTransaction(message)) {
      bytes = message.toBytes();
    } else {
      bytes = serializeTransaction({
        ...message,
        inputs: message.inputs.map((input) => ({
          ...input,
          spendingProof: undefined, // remove spendingProof from inputs
          extension: "extension" in input ? input.extension : (input.spendingProof?.extension ?? {})
        }))
      }).toBytes();
    }

    const pubKey = publicKey instanceof Uint8Array ? publicKey : publicKey.publicKey;
    return verify(bytes, ensureBytes(proof), pubKey);
  }
}

function buildKeyMapper(keys: ErgoHDKey[] | KeyMap) {
  const pskMap = new Map<string, ErgoHDKey>();

  // cache encoded public keys
  const keyMap = isKeyMap(keys) ? keys._ : keys;
  if (some(keyMap)) {
    for (const key of keyMap) pskMap.set(key.address.ergoTree, key);
  }

  return (input: EIP12UnsignedInput, index: number): ErgoHDKey | null => {
    if (isKeyMap(keys)) {
      const secret = keys[index];
      if (secret || secret === null) return secret;
    }

    const key = pskMap.get(input.ergoTree.toLowerCase());
    if (key) return key;

    throw new Error(
      `Unable to find the corresponding secret for the input ${input.index}:${input.boxId}`
    );
  };
}

function isKeyMap(keys: ErgoHDKey[] | KeyMap): keys is KeyMap {
  return !Array.isArray(keys);
}

export function generateProof(message: Uint8Array, key: ErgoHDKey): Uint8Array {
  const secret = key.privateKey;
  if (!secret) throw new Error("Private key is not present");
  try {
    return sign(message, secret);
  } finally {
    secret.fill(0);
  }
}

function proveInput(
  input: EIP12UnsignedInput,
  txBytes: Uint8Array,
  key: ErgoHDKey | null
): SignedInput {
  return {
    boxId: input.boxId,
    spendingProof: {
      extension: input.extension,
      proofBytes: key ? hex.encode(generateProof(txBytes, key)) : ""
    }
  };
}

function mapOutput(txId: string) {
  return (x: BoxCandidate<string>, i: number) => {
    const box: Box<string> = {
      boxId: "",
      ...x,
      transactionId: txId,
      index: i
    };
    box.boxId = hex.encode(blake2b256(serializeBox(box).toBytes()));

    return box;
  };
}

function flattenTransactionObject(tx: UnsignedTransaction): EIP12UnsignedTransaction {
  return isErgoUnsignedTransaction(tx) ? tx.toEIP12Object() : tx;
}

/*
 * The checks below look at the shape instead of using `instanceof`, which fails for objects
 * created by another loaded copy of the core package.
 */

function isErgoUnsignedTransaction(message: object): message is ErgoUnsignedTransaction {
  return "toEIP12Object" in message;
}

function isErgoMessage(message: object): message is ErgoMessage {
  return "serialize" in message;
}

/**
 * Transaction bytes commit to box ids only, so mismatching contents would go unnoticed.
 * All inputs must be checked, as a proof is valid for every input guarded by the same key.
 */
function validateInputs(tx: EIP12UnsignedTransaction): void {
  for (const [index, box] of tx.inputs.entries()) ensureValidBox(box, `input ${index}`);
  for (const [index, box] of tx.dataInputs.entries()) ensureValidBox(box, `data input ${index}`);
}

function ensureValidBox(box: Box<string>, label: string): void {
  if (ErgoBox.validate(box)) return;
  throw new Error(`The contents of the ${label} don't match its box id: ${box.boxId}`);
}
