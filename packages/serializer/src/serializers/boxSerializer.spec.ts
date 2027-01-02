import { type Box, byteSizeOf, ensureBigInt, first } from "@fleet-sdk/common";
import { blake2b256, hex } from "@fleet-sdk/crypto";
import { manyTokensBoxes, regularBoxes, validBoxes } from "_test-vectors";
import { mockUTxO } from "packages/mock-chain/src";
import { describe, expect, it, test } from "vitest";
import { boxVectors, deserializationTestVectors } from "../_test-vectors/boxVectors";
import { SigmaByteReader, SigmaByteWriter } from "../coders";
import {
  computeBoxId,
  deserializeBox,
  deserializeEmbeddedBox,
  estimateBoxSize,
  serializeBox
} from "./boxSerializer";

describe("ErgoBox serialization", () => {
  it.each(boxVectors)("Should serialize [$json.boxId]", (tv) => {
    expect(serializeBox(tv.json).encode(hex)).toBe(tv.hex);
  });

  it("Should fail with BoxCandidate without distinct tokens list", () => {
    expect(() => {
      serializeBox({
        boxId: "8f281813a88e3016d0e0e7b83c5917931f63b610e4dc9af84ad1adecae50778d",
        value: 14996250000n,
        creationHeight: 852571,
        ergoTree:
          "1014040004000e208c27dd9d8a35aac1e3167d58858c0a8b4059b277da790552e37eba22df9b903504000400040204020101040205a0c21e040204080500040c040204a0c21e0402050a05c8010402d806d601b2a5730000d602b5db6501fed9010263ed93e4c67202050ec5a7938cb2db63087202730100017302d603b17202d604e4c6b272027303000605d605d90105049590720573047204e4c6b272029972057305000605d606b07202860273067307d901063c400163d803d6088c720601d6098c720801d60a8c72060286029a72097308ededed8c72080293c2b2a5720900d0cde4c6720a040792c1b2a5720900730992da720501997209730ae4c6720a0605ea02d1ededededededed93cbc27201e4c6a7060e927203730b93db63087201db6308a793e4c6720104059db07202730cd9010741639a8c720701e4c68c72070206057e72030593e4c6720105049ae4c6a70504730d92c1720199c1a77e9c9a7203730e730f058c72060292da720501998c72060173109972049d9c720473117312b2ad7202d9010763cde4c672070407e4c6b2a5731300040400",
        assets: [
          {
            tokenId: "011d3364de07e5a26f0c4eef0852cddb387039a921b7154ef3cab22c6eda887f",
            amount: 1n
          }
        ],
        additionalRegisters: {
          R4: "05cab4cd9a03",
          R5: "04bc8968",
          R6: "0e20f7ef73c4a4ab91b84bb0a2905108d534114472ec057be3a57a9dfc9b1fbd85c1"
        }
      } as unknown as Box<string>);
    }).toThrow();
  });

  it.each(boxVectors)("Should compute the box ID [$json.boxId]", ({ json }) => {
    expect(computeBoxId(json)).toBe(json.boxId);
    expect(computeBoxId({ ...json, boxId: "" })).toBe(json.boxId);
  });

  it("Should estimate the box size in bytes", () => {
    for (const tv of boxVectors) {
      expect(estimateBoxSize(tv.json)).toBe(byteSizeOf(tv.hex));
    }

    for (const box of regularBoxes) {
      expect(estimateBoxSize(box)).toBe(serializeBox(box).length);
    }

    for (const box of manyTokensBoxes) {
      expect(estimateBoxSize(box)).toBe(serializeBox(box).length);
    }

    for (const box of validBoxes) {
      expect(estimateBoxSize(box)).toBe(serializeBox(box).length);
    }
  });

  it("Should estimate the box size in bytes with custom value", () => {
    for (const tv of boxVectors) {
      expect(estimateBoxSize(tv.json, ensureBigInt(tv.json.value) * 4n)).toBeGreaterThan(
        byteSizeOf(tv.hex)
      );
    }
  });

  it("Should estimate box candidate", () => {
    const output = {
      ergoTree: "deadbeef",
      assets: [],
      creationHeight: 1,
      additionalRegisters: {},
      value: 100000000n
    };

    expect(estimateBoxSize(output)).to.be.equal(46);
  });

  it("Should fail if creation height is undefined", () => {
    const output = {
      ...first(boxVectors).json,
      creationHeight: undefined as unknown as number
    };

    expect(() => estimateBoxSize(output)).toThrow();
  });

  test.each(deserializationTestVectors)("roundtrip box serialization, case: $name", ({ box }) => {
    const serialized = serializeBox(box).toBytes();
    const deserialized = deserializeBox(serialized);
    expect(deserialized).toEqual(box);

    const boxId = hex.encode(blake2b256(serialized));
    expect(deserialized.boxId).toEqual(boxId);
  });

  it("Should deserialize from SigmaByteReader", () => {
    const box = deserializationTestVectors[0].box;

    const serialized = serializeBox(box).toBytes();
    const deserialized = deserializeBox(new SigmaByteReader(serialized));
    expect(deserialized).toEqual(box);

    const boxId = hex.encode(blake2b256(serialized));
    expect(deserialized.boxId).toEqual(boxId);
  });

  it("Should parse box without the size flag", () => {
    const box = mockUTxO({
      ergoTree:
        "1014040004000e208c27dd9d8a35aac1e3167d58858c0a8b4059b277da790552e37eba22df9b903504000400040204020101040205a0c21e040204080500040c040204a0c21e0402050a05c8010402d806d601b2a5730000d602b5db6501fed9010263ed93e4c67202050ec5a7938cb2db63087202730100017302d603b17202d604e4c6b272027303000605d605d90105049590720573047204e4c6b272029972057305000605d606b07202860273067307d901063c400163d803d6088c720601d6098c720801d60a8c72060286029a72097308ededed8c72080293c2b2a5720900d0cde4c6720a040792c1b2a5720900730992da720501997209730ae4c6720a0605ea02d1ededededededed93cbc27201e4c6a7060e927203730b93db63087201db6308a793e4c6720104059db07202730cd9010741639a8c720701e4c68c72070206057e72030593e4c6720105049ae4c6a70504730d92c1720199c1a77e9c9a7203730e730f058c72060292da720501998c72060173109972049d9c720473117312b2ad7202d9010763cde4c672070407e4c6b2a5731300040400"
    });

    const serialized = serializeBox(box).toBytes();
    const deserialized = deserializeBox(serialized);

    expect(deserialized.ergoTree).toBe(box.ergoTree);
    expect(deserialized.value).toBe(BigInt(box.value));
    expect(deserialized.creationHeight).toBe(box.creationHeight);
    expect(deserialized.boxId).toBe(hex.encode(blake2b256(serialized)));
  });
});

describe("ErgoBox: Coll item-type parse-time rejection", () => {
  // SANTA vectors: vectors/wire/v5/authored/Box.stypeToRType_sites.json
  // (santa repo, commit 990350f7a4023462d006391e6dfda74f9b2ba728)

  // stypetortype-r4-collint-v0#0 — JVM: accepted (control)
  const COLL_INT_BOX =
    "c0843d0008cd0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f817980000011000000000000000000000000000000000000000000000000000000000000000000000";
  // stypetortype-r4-collt-v0#1 — JVM: errored
  const COLL_T_BOX =
    "c0843d0008cd0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f817980000010c67015400000000000000000000000000000000000000000000000000000000000000000000";
  // stypetortype-r4-collcollt-v0#2 — JVM: errored
  const COLL_COLL_T_BOX =
    "c0843d0008cd0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f817980000010c0c67015400000000000000000000000000000000000000000000000000000000000000000000";
  // stypetortype-r4-colloptt-v0#3 — JVM: errored
  const COLL_OPTION_T_BOX =
    "c0843d0008cd0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f817980000010c2467015400000000000000000000000000000000000000000000000000000000000000000000";
  // stypetortype-r4-collpairtint-v0#4 — JVM: errored
  const COLL_PAIR_T_INT_BOX =
    "c0843d0008cd0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f817980000010c3c6701540400000000000000000000000000000000000000000000000000000000000000000000";
  // stypetortype-r4-colltriplet-v0#5 — JVM: accepted (control)
  const COLL_TRIPLET_BOX =
    "c0843d0008cd0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f817980000010c48040467015400000000000000000000000000000000000000000000000000000000000000000000";

  // The rejection must throw a plain Error, not a subclass carrying the same message
  const expectPlainError = (fn: () => unknown): void => {
    let thrown: unknown;

    try {
      fn();
    } catch (err) {
      thrown = err;
    }

    expect(thrown).toBeInstanceOf(Error);
    expect((thrown as Error).constructor).toBe(Error);
  };

  it("should accept a box with a Coll[Int] register", () => {
    const box = deserializeBox(COLL_INT_BOX);

    expect(box.additionalRegisters.R4).toBe("1000");
  });

  it("should reject a box with a Coll[T] register", () => {
    expect(() => deserializeBox(COLL_T_BOX)).toThrowError(/Parsing error: Coll element type/);

    expectPlainError(() => deserializeBox(COLL_T_BOX));
  });

  it("should reject a box with a Coll[Coll[T]] register", () => {
    expect(() => deserializeBox(COLL_COLL_T_BOX)).toThrowError(/Parsing error: Coll element type/);

    expectPlainError(() => deserializeBox(COLL_COLL_T_BOX));
  });

  it("should reject a box with a Coll[Option[T]] register", () => {
    expect(() => deserializeBox(COLL_OPTION_T_BOX)).toThrowError(
      /Parsing error: Coll element type/
    );

    expectPlainError(() => deserializeBox(COLL_OPTION_T_BOX));
  });

  it("should reject a box with a Coll[(T, Int)] register", () => {
    expect(() => deserializeBox(COLL_PAIR_T_INT_BOX)).toThrowError(
      /Parsing error: Coll element type/
    );

    expectPlainError(() => deserializeBox(COLL_PAIR_T_INT_BOX));
  });

  it("should accept a box with a Coll[(Int, Int, T)] register", () => {
    const box = deserializeBox(COLL_TRIPLET_BOX);

    expect(box.additionalRegisters.R4).toBe("0c48040467015400");
  });

  it("Should encode and decode 128-token box using 1-byte UByte token count", () => {
    const assets = Array.from({ length: 128 }, (_, i) => ({
      tokenId: i.toString(16).padStart(64, "0"),
      amount: 1n
    }));
    const box = {
      boxId: "0".repeat(64),
      transactionId: "1".repeat(64),
      index: 0,
      value: 1000000n,
      ergoTree: "0008cd0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798",
      creationHeight: 100,
      assets,
      additionalRegisters: {}
    };
    const serialized = serializeBox(box, new SigmaByteWriter(8192)).toBytes();
    // value (3 bytes) + ergoTree (36 bytes) + creationHeight (1 byte) precede the token count,
    // which must be followed immediately by the first token id
    expect(hex.encode(serialized.subarray(40, 73))).toBe(`80${assets[0].tokenId}`);
    expect(estimateBoxSize(box)).toBe(serialized.length);
    const deserialized = deserializeBox(serialized);
    expect(deserialized.assets).toHaveLength(128);
    expect(deserialized.boxId).toBe(hex.encode(blake2b256(serialized)));
  });

  it("Should reject boxes with more than 255 tokens", () => {
    const assets = Array.from({ length: 256 }, (_, i) => ({
      tokenId: i.toString(16).padStart(64, "0"),
      amount: 1n
    }));
    const box = {
      boxId: "0".repeat(64),
      transactionId: "1".repeat(64),
      index: 0,
      value: 1000000n,
      ergoTree: "0008cd0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798",
      creationHeight: 100,
      assets,
      additionalRegisters: {}
    };
    expect(() => serializeBox(box, new SigmaByteWriter(16384))).toThrow(
      "Array length 256 exceeds maximum 255."
    );
  });

  it("Should reject non-densely packed, unexpected, or out-of-range additional registers", () => {
    const baseBox = {
      boxId: "0".repeat(64),
      transactionId: "1".repeat(64),
      index: 0,
      value: 1000000n,
      ergoTree: "0008cd0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798",
      creationHeight: 100,
      assets: [],
      additionalRegisters: {
        R4: "0402",
        R6: "0404"
      }
    };
    expect(() => serializeBox(baseBox)).toThrow("densely packed");
    expect(() => estimateBoxSize(baseBox)).toThrow("densely packed");

    const invalidKeyBox = {
      ...baseBox,
      additionalRegisters: {
        R4: "0402",
        R10: "0404"
      } as unknown as Box["additionalRegisters"]
    };
    expect(() => serializeBox(invalidKeyBox)).toThrow("Unexpected additional register key: R10.");
    expect(() => estimateBoxSize(invalidKeyBox)).toThrow(
      "Unexpected additional register key: R10."
    );

    // Mutate register count byte from 0x00 to 0x07 in a serialized box with no registers
    const validBytes = serializeBox({ ...baseBox, additionalRegisters: {} }).toBytes();
    const regCountIdx = validBytes.length - 33 - 1; // 32-byte txId + 1-byte index (0) precedes end
    const corrupted = new Uint8Array(validBytes);
    corrupted[regCountIdx] = 7;
    expect(() => deserializeBox(corrupted)).toThrow("Box register count 7 exceeds maximum 6.");
  });

  it("Should deserialize embedded boxes directly and hash canonicalized registers into boxId", () => {
    const tokenId = "011d3364de07e5a26f0c4eef0852cddb387039a921b7154ef3cab22c6eda887f";
    const txId = "1d823ee9ea823cc80232a19181efad41d66849c33ed5d0d6c5750b8d60f1d664";
    const embeddedWithTrueLeaf = "c0843d0008d301010001017f";
    const box = deserializeEmbeddedBox(
      new SigmaByteReader(embeddedWithTrueLeaf),
      [tokenId],
      txId,
      0
    );

    expect(box.assets).toEqual([{ tokenId, amount: 1n }]);
    expect(box.additionalRegisters).toEqual({ R4: "0101" });
    expect(box.boxId).toBe(computeBoxId(box));
  });

  it("Should roundtrip box with SigmaProp register", () => {
    const box = mockUTxO({
      ergoTree: "19090104c801d191a37300",
      additionalRegisters: {
        R4: "08cd0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798"
      }
    });

    const serialized = serializeBox(box).toBytes();
    const deserialized = deserializeBox(serialized);
    expect(deserialized).toEqual(box);

    const boxId = hex.encode(blake2b256(serialized));
    expect(deserialized.boxId).toEqual(boxId);
  });
});
