import {
  type EIP12UnsignedTransaction,
  Network,
  type TokenAmount,
  ensureDefaults,
  utxoDiff,
  utxoSum
} from "@fleet-sdk/common";
import { ErgoBox, InsufficientBoxValue } from "@fleet-sdk/core";
import { bigintBE, hex } from "@fleet-sdk/crypto";
import { estimateBoxSize } from "@fleet-sdk/serializer";
import type { ErgoHDKey } from "@fleet-sdk/wallet";
import {
  type BlockchainParameters,
  type BlockchainStateContext,
  ProverBuilder$
} from "sigmastate-js/main";
import { mockBlockchainStateContext } from "./objectMocking";

/**
 * blockchain parameters at height 1283632
 */
export const BLOCKCHAIN_PARAMETERS: BlockchainParameters = {
  storageFeeFactor: 1250000,
  minValuePerByte: 360,
  maxBlockSize: 1271009,
  tokenAccessCost: 100,
  inputCost: 2407,
  dataInputCost: 100,
  outputCost: 197,
  maxBlockCost: 8001091,
  softForkStartingHeight: undefined,
  softForkVotesCollected: undefined,
  blockVersion: 3
};

export type TransactionExecutionSuccess = {
  success: true;
};

export type TransactionExecutionFailure = {
  success: false;
  reason: Error;
};

export type TransactionExecutionResult = TransactionExecutionSuccess | TransactionExecutionFailure;

export type ExecutionParameters = {
  context?: BlockchainStateContext;
  parameters?: BlockchainParameters;
  network?: Network;
  baseCost?: number;
};

export function execute(
  unsignedTx: EIP12UnsignedTransaction,
  keys: ErgoHDKey[],
  parameters?: ExecutionParameters
): TransactionExecutionResult {
  for (const key of keys) {
    if (!key.hasPrivateKey()) {
      throw new Error(`ErgoHDKey '${hex.encode(key.publicKey)}' must have a private key.`);
    }
  }

  const params = ensureDefaults(parameters, {
    context: parameters?.context ?? mockBlockchainStateContext(),
    parameters: BLOCKCHAIN_PARAMETERS,
    network: Network.Mainnet,
    baseCost: 0
  });

  try {
    ensureMinBoxValues(unsignedTx, params.parameters.minValuePerByte);

    const builder = ProverBuilder$.create(params.parameters, params.network);
    for (const key of keys) {
      builder.withDLogSecret(bigintBE.encode(key.privateKey as Uint8Array));
    }
    const prover = builder.build();

    const reducedTx = prover.reduce(
      params.context,
      unsignedTx,
      unsignedTx.inputs,
      unsignedTx.dataInputs,
      getBurningTokens(unsignedTx),
      params.baseCost
    );

    prover.signReduced(reducedTx);

    return { success: true };
  } catch (e) {
    return { success: false, reason: e as Error };
  }
}

/**
 * The interpreter only evaluates scripts, so the minimum box value, which
 * is a transaction validation rule of the node, needs to be checked apart.
 */
function ensureMinBoxValues(tx: EIP12UnsignedTransaction, valuePerByte: number): void {
  for (const [index, output] of tx.outputs.entries()) {
    // the id is only a placeholder, as it has a fixed size
    const box = new ErgoBox(output, tx.inputs[0].boxId, index);
    const minValue = BigInt(estimateBoxSize(box)) * BigInt(valuePerByte);
    if (box.value < minValue) throw new InsufficientBoxValue(index, box.value, minValue);
  }
}

function getBurningTokens(tx: EIP12UnsignedTransaction): TokenAmount<bigint>[] {
  const diff = utxoDiff(utxoSum(tx.inputs), utxoSum(tx.outputs));
  if (diff.tokens.length > 0) {
    diff.tokens = diff.tokens.filter((x) => x.tokenId !== tx.inputs[0].boxId);
  }

  return diff.tokens;
}
