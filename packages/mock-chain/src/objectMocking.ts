import type { Box, NonMandatoryRegisters } from "@fleet-sdk/common";
import { SAFE_MIN_BOX_VALUE } from "@fleet-sdk/core";
import { hex } from "@fleet-sdk/crypto";
import { blake2b256, randomBytes } from "@fleet-sdk/crypto";
import { SigmaByteWriter, serializeBox } from "@fleet-sdk/serializer";
import { AvlTree, type BlockchainStateContext, GroupElement$ } from "sigmastate-js/main";
import { BLOCK_TIME_MS } from "./constants";

type MockBoxOptions = Partial<Omit<Box<bigint>, "boxId">> & {
  ergoTree: string;
};

/**
 * Mocks a UTxO with a valid box ID, filling omitted fields with default values.
 * The types of `additionalRegisters` are preserved when provided.
 */
export function mockUTxO<R extends NonMandatoryRegisters>(
  mock: MockBoxOptions & { additionalRegisters: R }
): Box<bigint, R & NonMandatoryRegisters>;
export function mockUTxO(mock: MockBoxOptions): Box<bigint>;
export function mockUTxO(mock: MockBoxOptions): Box<bigint> {
  const box: Box<bigint> = {
    boxId: "",

    value: mock.value ?? SAFE_MIN_BOX_VALUE,
    ergoTree: mock.ergoTree,
    assets: mock.assets ?? [],
    creationHeight: mock.creationHeight ?? 849741,
    additionalRegisters: mock.additionalRegisters ?? {},

    transactionId: mock.transactionId ?? getRandomId(),
    index: mock.index ?? 0
  };

  const bytes = serializeBox(box).toBytes();
  box.boxId = hex.encode(blake2b256(bytes));

  return box;
}

function getRandomId() {
  return hex.encode(randomBytes(32));
}

export type HeaderMockingOptions = {
  parentId?: string;
  version?: number;
  fromHeight?: number;
  fromTimestamp?: number;
};

export type BlockchainContextMockingOptions = {
  headers?: { quantity: number } & HeaderMockingOptions;
};

export type PoWSolutions = { pk: string; w: string; n: string; d: string };

export type Header = {
  id: string;
  parentId: string;
  version: number;
  height: number;
  adProofsRoot: string;
  stateRoot: string;
  transactionsRoot: string;
  timestamp: number;
  nBits: number;
  extensionHash: string;
  powSolutions: PoWSolutions;
  votes: string;
};

export function mockHeaders(count: number, options?: HeaderMockingOptions) {
  const headers = new Array<Header>(count);
  const height = options?.fromHeight ?? count;
  const timestamp = options?.fromTimestamp ?? Date.now();
  const version = options?.version ?? 3;
  let parentId = options?.parentId || getRandomId();

  for (let i = count - 1; i >= 0; i--) {
    const header = {
      parentId,
      version,
      // chains can start below `count`, but negative heights are not serializable
      height: Math.max(height - i, 0),
      adProofsRoot: "094a38dca68383996db603b11d7a4a2c2ca2cfd45946208c89fdcf73fa4bed2f",
      stateRoot: "6c64d4ffdf34b31b81c8fbb7cebb78ce12f5c7e5c61864c6523bf1481c8011c619",
      transactionsRoot: "0c9778e550d39b8423a2247a73a05169369054ef6edaf30f2842b223ed3cc450",
      timestamp: timestamp - i * BLOCK_TIME_MS,
      nBits: 118081018,
      extensionHash: "33c61204c775128d6d19754d9be6b4c7ab06a2af7d8f95e6662df476a394be51",
      powSolutions: {
        pk: "0295facb78290ac2b55f1453204d49df37be5bae9f185ed6704c1ba3ee372280c1",
        w: "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798",
        n: "712b000abb1f4e33",
        d: "0"
      },
      votes: "000000"
    };

    parentId = calcHeaderId(header);
    headers[i] = { id: parentId, ...header };
  }

  return headers;
}

/**
 * Calculates the header id as the hash of the serialized header. Sigmastate
 * derives ids by itself and requires `parentId`s to match them.
 */
function calcHeaderId(header: Omit<Header, "id">): string {
  const { powSolutions: pow } = header;
  const writer = new SigmaByteWriter(512)
    .write(header.version)
    .writeHex(header.parentId)
    .writeHex(header.adProofsRoot)
    .writeHex(header.transactionsRoot)
    .writeHex(header.stateRoot)
    .writeBigUInt(BigInt(header.timestamp))
    .writeHex(header.extensionHash)
    .writeHex(header.nBits.toString(16).padStart(8, "0"))
    .writeUInt(header.height)
    .writeHex(header.votes);

  if (header.version === 1) {
    // Autolykos v1, the trailing zero is the length of the always empty `d`
    writer.writeHex(pow.pk).writeHex(pow.w).writeHex(pow.n).write(0);
  } else {
    // the leading zero is the length of the unparsed bytes
    writer.write(0).writeHex(pow.pk).writeHex(pow.n);
  }

  return hex.encode(blake2b256(writer.toBytes()));
}

// sigmastate-js typings don't declare the constructor parameters
const AvlTreeConstructor = AvlTree as unknown as new (
  digest: string,
  insertAllowed: boolean,
  updateAllowed: boolean,
  removeAllowed: boolean,
  keyLength: number,
  valueLengthOpt: number | undefined
) => AvlTree;

export function mockBlockchainStateContext(options?: BlockchainContextMockingOptions) {
  const headers = mockHeaders((options?.headers?.quantity ?? 10) + 1, options?.headers).map(
    (h) => ({
      ...h,
      ADProofsRoot: h.adProofsRoot,
      stateRoot: new AvlTreeConstructor(h.stateRoot, true, true, true, 32, undefined),
      timestamp: BigInt(h.timestamp),
      nBits: BigInt(h.nBits),
      extensionRoot: h.extensionHash,
      minerPk: GroupElement$.fromPointHex(h.powSolutions.pk),
      powOnetimePk: GroupElement$.fromPointHex(h.powSolutions.w),
      powNonce: h.powSolutions.n,
      powDistance: BigInt(h.powSolutions.d),
      // not in sigmastate-js typings, but required when converting headers
      unparsedBytes: ""
    })
  );

  return {
    sigmaLastHeaders: headers.slice(1),
    previousStateDigest: headers[1].stateRoot.digest,
    sigmaPreHeader: headers[0]
  } as BlockchainStateContext;
}
