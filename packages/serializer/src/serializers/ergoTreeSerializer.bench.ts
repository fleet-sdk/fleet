import { FEE_CONTRACT } from "@fleet-sdk/common";
import { hex } from "@fleet-sdk/crypto";
import { bench, describe } from "vitest";
import { unsizedTreeBoxVectors } from "../_test-vectors/ergoTreeVectors";
import { SigmaByteReader } from "../coders";
import { readErgoTree } from "./ergoTreeSerializer";

const mainnetTrees = unsizedTreeBoxVectors.map((v) => hex.decode(v.box.ergoTree));
const feeContract = hex.decode(FEE_CONTRACT);
const p2pk = hex.decode("0008cd0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798");

describe("Read unsized ErgoTree", () => {
  bench("mainnet trees", () => {
    for (const tree of mainnetTrees) readErgoTree(new SigmaByteReader(tree));
  });

  bench("miner fee contract", () => {
    readErgoTree(new SigmaByteReader(feeContract));
  });

  bench("P2PK", () => {
    readErgoTree(new SigmaByteReader(p2pk));
  });
});
