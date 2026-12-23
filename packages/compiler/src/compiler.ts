import {
  assert,
  Network,
  ensureDefaults,
  ergoTreeHeaderFlags,
  isEmpty,
  isHex
} from "@fleet-sdk/common";
import { ErgoTree } from "@fleet-sdk/core";
import { SConstant } from "@fleet-sdk/serializer";
import {
  SigmaCompiler$,
  type SigmaCompilerNamedConstantsMap,
  Value,
  Value$
} from "sigmastate-js/main";

export type NamedConstantsMap = {
  [key: string]: string | Value | SConstant;
};

type CompilerOptionsBase = {
  /**
   * Optional version number of the ErgoTree output.
   * @default 1
   */
  version?: number;

  /**
   * Map of named constants.
   */
  map?: NamedConstantsMap;

  /**
   * Segregate Sigma constants in the ErgoTree output.
   * @default true
   */
  segregateConstants?: boolean;

  /**
   * Network type, either "mainnet", "testnet", `Network.Mainnet`, or `Network.Testnet`.
   * @default "mainnet"
   */
  network?: "mainnet" | "testnet" | Network;
};

export type CompilerOptionsForErgoTreeV0 = CompilerOptionsBase & {
  version?: 0;

  /**
   * Include size in the ErgoTree header.
   * @default false
   */
  includeSize?: boolean;
};

export type CompilerOptionsForErgoTreeV1 = CompilerOptionsBase & {
  version?: 1;
};

export type CompilerOptionsForErgoTreeV2 = CompilerOptionsBase & {
  version?: 2;
};

export type CompilerOptionsForErgoTreeV3 = CompilerOptionsBase & {
  version?: 3;
};

export type CompilerOptions =
  | CompilerOptionsForErgoTreeV0
  | CompilerOptionsForErgoTreeV1
  | CompilerOptionsForErgoTreeV2
  | CompilerOptionsForErgoTreeV3;

const MAX_ERGO_TREE_VERSION = 3;

export const compilerDefaults: Required<CompilerOptions> = {
  version: 1,
  map: {},
  segregateConstants: true,
  network: "mainnet"
};

/**
 * Compiles a given ErgoScript with specified compiler options.
 *
 * @param script - The script to be compiled.
 * @param options - Optional compiler options to customize the compilation process.
 * @returns The output of the compilation process.
 */
export function compile(script: string, options?: CompilerOptions): ErgoTree {
  const opt = ensureDefaults(options, compilerDefaults);
  assert(
    Number.isInteger(opt.version) && opt.version >= 0 && opt.version <= MAX_ERGO_TREE_VERSION,
    `Unsupported version: expected an integer from 0 to ${MAX_ERGO_TREE_VERSION}, got ${opt.version}.`
  );

  let headerFlags = 0x00 | opt.version;
  if (opt.version > 0 || (opt.version === 0 && opt.includeSize)) {
    headerFlags |= ergoTreeHeaderFlags.sizeInclusion;
  }

  const network = resolveNetwork(opt.network);
  const compiler =
    network === Network.Mainnet ? SigmaCompiler$.forMainnet() : SigmaCompiler$.forTestnet();

  const output = compiler
    .compile(parseNamedConstantsMap(opt.map), opt.segregateConstants, headerFlags, script)
    // use .toHex() to avoid production errors as fullOpt builder of Sigma-JS renames .bytes().u
    // to something else
    .toHex();

  return new ErgoTree(output, network);
}

function resolveNetwork(network: "mainnet" | "testnet" | Network): Network {
  if (network === "mainnet" || network === Network.Mainnet) return Network.Mainnet;
  if (network === "testnet" || network === Network.Testnet) return Network.Testnet;

  throw new Error(`Invalid network: '${String(network)}'.`);
}

export function parseNamedConstantsMap(map: NamedConstantsMap): SigmaCompilerNamedConstantsMap {
  if (isEmpty(map)) return map;

  const sigmaMap: SigmaCompilerNamedConstantsMap = {};
  for (const key in map) sigmaMap[key] = toSigmaConstant(map[key]);

  return sigmaMap;
}

export function toSigmaConstant(constant: string | Value | SConstant): Value {
  if (typeof constant === "string") {
    assert(isHex(constant), `'${constant}' is not a valid hex string.`);
    return Value$.fromHex(constant);
  }
  if (constant instanceof SConstant) return Value$.fromHex(constant.toHex());
  if (constant instanceof Value) return constant;

  throw new Error("Unsupported constant object mapping.");
}
