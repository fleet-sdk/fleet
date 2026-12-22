import { FEE_CONTRACT } from "@fleet-sdk/common";
import { hex } from "@fleet-sdk/crypto";
import { describe, expect, it, test } from "vitest";
import { unsizedTreeBoxVectors } from "../_test-vectors/ergoTreeVectors";
import { SigmaByteReader } from "../coders";
import { readErgoTree } from "./ergoTreeSerializer";

const TRAILING = "deadbeef0102";

function read(treeHex: string, trailing = TRAILING) {
  const reader = new SigmaByteReader(treeHex + trailing);
  return { tree: hex.encode(readErgoTree(reader)), reader };
}

describe("readErgoTree", () => {
  const sizedTree = "19090104c801d191a37300"; // sized v1 tree with segregated constants
  const p2pk = "0008cd0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798";

  describe("real mainnet trees without the size flag", () => {
    test.each(unsizedTreeBoxVectors)("consumes exactly the tree bytes [$name]", ({ box }) => {
      const { tree, reader } = read(box.ergoTree);

      expect(tree).toBe(box.ergoTree);
      expect(reader.cursor).toBe(box.ergoTree.length / 2);
      expect(hex.encode(reader.readRemainingBytes())).toBe(TRAILING);
    });

    test.each(unsizedTreeBoxVectors)("throws if truncated [$name]", ({ box }) => {
      const bytes = hex.decode(box.ergoTree);
      for (let len = 1; len < bytes.length; len++) {
        expect(() => readErgoTree(new SigmaByteReader(bytes.slice(0, len)))).toThrow();
      }
    });
  });

  it("covers v0 trees with and without constant segregation", () => {
    const headers = unsizedTreeBoxVectors.map((v) => v.box.ergoTree.slice(0, 2));
    expect(headers).toContain("00");
    expect(headers).toContain("10");
  });

  it("returns the original bytes of a sized tree", () => {
    const { tree, reader } = read(sizedTree);

    expect(tree).toBe(sizedTree);
    expect(hex.encode(reader.readRemainingBytes())).toBe(TRAILING);
  });

  it("returns the original bytes of a sized tree with a non-canonical size", () => {
    // size 2 encoded as 0x82 0x00 (non-canonical VLQ)
    const { tree, reader } = read("0882000101", "ff");

    expect(tree).toBe("0882000101");
    expect(hex.encode(reader.readRemainingBytes())).toBe("ff");
  });

  it("parses the miner fee contract as a regular unsized tree", () => {
    const { tree, reader } = read(FEE_CONTRACT);

    expect(tree).toBe(FEE_CONTRACT);
    expect(hex.encode(reader.readRemainingBytes())).toBe(TRAILING);
  });

  it("handles P2PK contracts", () => {
    const { tree, reader } = read(p2pk);

    expect(tree).toBe(p2pk);
    expect(hex.encode(reader.readRemainingBytes())).toBe(TRAILING);
  });

  it("falls back to the generic path if the P2PK prefix has an invalid public key", () => {
    // header 0x00 + BoolToSigmaProp(TrueLeaf) is not a P2PK
    const { tree, reader } = read("00d17f");

    expect(tree).toBe("00d17f");
    expect(hex.encode(reader.readRemainingBytes())).toBe(TRAILING);
  });

  it("throws if the constants count exceeds the limit", () => {
    // header 0x10 + VLQ(4097)
    expect(() => read("108120")).toThrow("ErgoTree parsing error: too many constants.");
  });

  it("accepts the maximum constants count before failing on missing data", () => {
    // header 0x10 + VLQ(4096), no constants
    expect(() => read("108020", "")).toThrow();
  });

  it("throws if a sized tree declares more bytes than available", () => {
    expect(() => read("1810aabbcc", "")).toThrow("unexpected end of input");
  });

  it("throws on empty input", () => {
    expect(() => readErgoTree(new SigmaByteReader(new Uint8Array(0)))).toThrow();
  });

  it("throws on garbage input", () => {
    expect(() => read("10ffffffffffff", "")).toThrow();
    expect(() => read("00ff", "")).toThrow();
  });
});

describe("readErgoTree: Coll item-type rejection", () => {
  it("rejects an unsized tree with an inline Coll[T] constant", () => {
    // SANTA vector: vectors/wire/v5/authored/ErgoTree.stypeToRType_sites.json
    // (santa repo, commit 990350f7a4023462d006391e6dfda74f9b2ba728),
    // entry stypetortype-collt-empty-unsized-v0#3 — JVM: errored
    expect(() => readErgoTree(new SigmaByteReader("00d193b10c670154000400"))).toThrowError(
      /Parsing error: Coll element type/
    );
  });
});
