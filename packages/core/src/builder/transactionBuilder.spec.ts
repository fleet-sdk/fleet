import { type Amount, type BoxCandidate, Network } from "@fleet-sdk/common";
import { ensureBigInt, first, some, sumBy, utxoSum } from "@fleet-sdk/common";
import { FEE_CONTRACT, RECOMMENDED_MIN_FEE_VALUE } from "@fleet-sdk/common";
import { utf8 } from "@fleet-sdk/crypto";
import {
  SBool,
  SByte,
  SColl,
  SInt,
  decode,
  estimateBoxSize,
  serializeBox
} from "@fleet-sdk/serializer";
import { invalidBoxes, manyTokensBoxes, regularBoxes } from "_test-vectors";
import { compile } from "packages/compiler/src";
import * as otherCore from "packages/core/dist";
import { MockChain, mockUTxO } from "packages/mock-chain/src";
import { describe, expect, it, vi } from "vitest";
import {
  InsufficientBoxValue,
  InsufficientInputs,
  InsufficientTokenAmount,
  InvalidInput,
  NotFoundError,
  UnresolvedContextExtension
} from "../errors";
import { MalformedTransaction } from "../errors/malformedTransaction";
import { NonStandardizedMinting } from "../errors/nonStandardizedMinting";
import { NotAllowedTokenBurning } from "../errors/notAllowedTokenBurning";
import {
  ErgoAddress,
  ErgoUnsignedInput,
  type ErgoUnsignedTransaction,
  InputsCollection,
  MAX_TOKENS_PER_BOX
} from "../models";
import {
  BOX_VALUE_PER_BYTE,
  OutputBuilder,
  SAFE_MIN_BOX_VALUE,
  estimateMinBoxValue
} from "./outputBuilder";
import { CherryPickSelectionStrategy } from "./selector";
import { type ConfigureCallback, type FleetPlugin, TransactionBuilder } from "./transactionBuilder";

const height = 844540;
const a1 = {
  address: "9hXBB1FS1UT5kiopced1LYXgPDoFgoFQsGnqPCbRaLZZ1YbJJHD",
  ergoTree: "0008cd038b5954b32bca426795d0f44abb147a561e2f7debad8c87e667b8f8c3fd3c56dd"
};

const a2 = {
  address: "9fRusAarL1KkrWQVsxSRVYnvWxaAT2A96cKtNn9tvPh5XUyCisr",
  ergoTree: "0008cd0278011ec0cf5feb92d61adb51dcb75876627ace6fd9446ab4cabc5313ab7b39a7"
};

describe("basic construction", () => {
  const token1 = "1fd6e032e8476c4aa54c18c1a308dce83940e8f4a28f576440513ed7326ad489";

  it("Should create an empty transaction builder", () => {
    const builder = new TransactionBuilder(height);

    expect(builder.inputs).toHaveLength(0);
    expect(builder.dataInputs).toHaveLength(0);
    expect(builder.outputs).toHaveLength(0);
    expect(builder.changeAddress).toBeFalsy();
    expect(builder.fee).toBeFalsy();
    expect(builder.burning).toBeFalsy();
    expect(builder.settings).toBeTruthy();
    expect(builder.creationHeight).toBe(height);
  });

  it("Should create a transaction builder with inputs", () => {
    const builder = new TransactionBuilder(height).from(regularBoxes);

    expect(builder.inputs).toHaveLength(regularBoxes.length);
    expect(builder.dataInputs).toHaveLength(0);
    expect(builder.outputs).toHaveLength(0);
    expect(builder.changeAddress).toBeFalsy();
    expect(builder.fee).toBeFalsy();
    expect(builder.burning).toBeFalsy();
    expect(builder.settings).toBeTruthy();
    expect(builder.creationHeight).toBe(height);
  });

  it("Should create a transaction builder with inputs from collection", () => {
    const inputsCollection = new InputsCollection(regularBoxes);
    const builder = new TransactionBuilder(height).from(inputsCollection);

    expect(builder.inputs).toHaveLength(regularBoxes.length);
    expect(builder.dataInputs).toHaveLength(0);
    expect(builder.outputs).toHaveLength(0);
    expect(builder.changeAddress).toBeFalsy();
    expect(builder.fee).toBeFalsy();
    expect(builder.burning).toBeFalsy();
    expect(builder.settings).toBeTruthy();
    expect(builder.creationHeight).toBe(height);
  });

  it("Should create transaction builder with inputs from multiple sources", () => {
    const builder = new TransactionBuilder(height).from(regularBoxes).and.from(manyTokensBoxes);

    expect(builder.inputs).toHaveLength(regularBoxes.length + manyTokensBoxes.length);
    expect(builder.dataInputs).toHaveLength(0);
    expect(builder.outputs).toHaveLength(0);
    expect(builder.changeAddress).toBeFalsy();
    expect(builder.fee).toBeFalsy();
    expect(builder.burning).toBeFalsy();
    expect(builder.settings).toBeTruthy();
    expect(builder.creationHeight).toBe(height);
  });

  it("Should add data inputs", () => {
    const builder = new TransactionBuilder(height)
      .from(regularBoxes)
      .withDataFrom(regularBoxes.slice(0, 2));

    expect(builder.inputs).toHaveLength(regularBoxes.length);
    expect(builder.dataInputs).toHaveLength(2);
    expect(builder.outputs).toHaveLength(0);
  });

  it("Should add outputs", () => {
    const builder = new TransactionBuilder(height)
      .from(regularBoxes)
      .to(new OutputBuilder(SAFE_MIN_BOX_VALUE, a1.address, height));

    expect(builder.outputs).toHaveLength(1);
    expect(builder.inputs).toHaveLength(regularBoxes.length);
    expect(builder.dataInputs).toHaveLength(0);
  });

  it("Should place outputs at specific index", () => {
    const firstOutput = new OutputBuilder(SAFE_MIN_BOX_VALUE, a1.address, height);
    const secondOutput = new OutputBuilder(SAFE_MIN_BOX_VALUE * 2n, a1.address, height);

    const builder = new TransactionBuilder(height)
      .from(regularBoxes)
      .to([firstOutput, secondOutput]);

    expect(builder.outputs.at(0)).toBe(firstOutput);
    expect(builder.outputs.at(1)).toBe(secondOutput);

    const placedOutput = new OutputBuilder(SAFE_MIN_BOX_VALUE * 3n, a2.address, height);

    builder.and.to(placedOutput, { index: 1 });
    expect(builder.outputs.length).toBe(3);

    expect(builder.outputs.at(0)).toBe(firstOutput); // should remain unchanged
    expect(builder.outputs.at(1)).toBe(placedOutput); // should be placed at index = 1
    expect(builder.outputs.at(2)).toBe(secondOutput); // should be moved to third place
  });

  it("Should set change address by base58 encoded address", () => {
    const builder = new TransactionBuilder(height).from(regularBoxes).sendChangeTo(a1.address);

    expect(builder.changeAddress?.toString()).toBe(a1.address);
  });

  it("Should set change address by ErgoTree", () => {
    const builder = new TransactionBuilder(height).from(regularBoxes).sendChangeTo(a1.ergoTree);

    expect(builder.changeAddress?.toString()).toBe(a1.address);
    expect(builder.changeAddress?.ergoTree).toBe(a1.ergoTree);
    expect(builder.changeAddress?.network).toBe(Network.Mainnet);
  });

  it("Should set change address by ErgoAddress", () => {
    const address = ErgoAddress.fromBase58(a1.address);
    const builder = new TransactionBuilder(height).from(regularBoxes).sendChangeTo(address);

    expect(builder.changeAddress).toBe(address);
  });

  it("Should set fee amount", () => {
    const fee = RECOMMENDED_MIN_FEE_VALUE * 3n;
    const builder = new TransactionBuilder(height).from(regularBoxes).payFee(fee);

    expect(builder.fee).toBe(fee);
  });

  it("Should update creation height", () => {
    const builder = new TransactionBuilder(1);
    expect(builder.creationHeight).to.be.equal(1);

    builder.atHeight(2);
    expect(builder.creationHeight).to.be.equal(2);
  });

  it("Should set min recommended fee amount", () => {
    const builder = new TransactionBuilder(height).from(regularBoxes).payMinFee();

    expect(builder.fee).toBe(RECOMMENDED_MIN_FEE_VALUE);
  });

  it("Should set burning tokens", () => {
    const builder = new TransactionBuilder(height).from(regularBoxes).burnTokens({
      tokenId: token1,
      amount: "1"
    });

    expect(builder.burning).toHaveLength(1);
    expect(builder.burning?.toArray()[0]).toEqual({
      tokenId: token1,
      amount: 1n
    });
  });

  it("Should set transaction building settings", () => {
    const builder = new TransactionBuilder(height).from(regularBoxes);
    expect(builder.settings.canBurnTokens).toBeFalsy();
    expect(builder.settings.maxTokensPerChangeBox).toBe(MAX_TOKENS_PER_BOX);
    expect(builder.settings.valuePerByte).toBe(BOX_VALUE_PER_BYTE);

    builder.configure((settings) => {
      settings.allowTokenBurning(true).setMaxTokensPerChangeBox(10).setValuePerByte(500n);
    });

    expect(builder.settings.canBurnTokens).toBeTruthy();
    expect(builder.settings.maxTokensPerChangeBox).toBe(10);
    expect(builder.settings.valuePerByte).toBe(500n);
  });

  it("Should eject context", () => {
    const builder = new TransactionBuilder(height).from(regularBoxes);

    builder.eject(({ inputs, dataInputs, outputs, burning, settings }) => {
      expect(inputs).toBe(builder.inputs);
      expect(dataInputs).toBe(builder.dataInputs);
      expect(outputs).toBe(builder.outputs);
      expect(burning).toBe(builder.burning);
      expect(settings).toBe(builder.settings);
    });
  });
});

describe("Building", () => {
  it("Should build without change and fee", () => {
    const inputs = [first(regularBoxes)];
    const inputsSum = sumBy(inputs, (x) => x.value);
    const transaction = new TransactionBuilder(height)
      .from(inputs)
      .to(new OutputBuilder(inputsSum, a1.address))
      .build()
      .toPlainObject();

    expect(transaction.inputs).toHaveLength(inputs.length);
    expect(transaction.inputs).toEqual(
      inputs.map((input) => ({ boxId: input.boxId, extension: {} }))
    );

    expect(transaction.dataInputs).toHaveLength(0);

    expect(transaction.outputs).toHaveLength(1);
    expect(sumBy(transaction.outputs, (x) => ensureBigInt(x.value))).toBe(inputsSum);
    expect(transaction.outputs.flatMap((x) => x.assets)).toHaveLength(0);
  });

  it("Should build without change", () => {
    const inputs = [first(regularBoxes)];
    const inputsSum = sumBy(inputs, (x) => x.value);
    const transaction = new TransactionBuilder(height)
      .from(inputs)
      .to(new OutputBuilder(inputsSum - RECOMMENDED_MIN_FEE_VALUE, a1.address))
      .payFee(RECOMMENDED_MIN_FEE_VALUE)
      .build()
      .toPlainObject();

    expect(transaction.inputs).toHaveLength(inputs.length);
    expect(transaction.inputs).toEqual(
      inputs.map((input) => ({ boxId: input.boxId, extension: {} }))
    );

    expect(transaction.dataInputs).toHaveLength(0);

    expect(transaction.outputs).toHaveLength(2);
    const customOutput = transaction.outputs[0];
    const feeOutput = transaction.outputs[1];

    expect(customOutput.ergoTree).toBe(a1.ergoTree);
    expect(customOutput.creationHeight).toBe(height);
    expect(ensureBigInt(customOutput.value)).toBe(inputsSum - RECOMMENDED_MIN_FEE_VALUE);
    expect(customOutput.assets).toHaveLength(0);
    expect(customOutput.additionalRegisters).toEqual({});

    expect(feeOutput.ergoTree).toBe(FEE_CONTRACT);
    expect(feeOutput.creationHeight).toBe(height);
    expect(ensureBigInt(feeOutput.value)).toBe(RECOMMENDED_MIN_FEE_VALUE);
    expect(feeOutput.assets).toHaveLength(0);
    expect(feeOutput.additionalRegisters).toEqual({});

    expect(sumBy(transaction.outputs, (x) => ensureBigInt(x.value))).toBe(inputsSum);
  });

  it("Should 'manually' build babel transaction", () => {
    const babelBox = {
      boxId: "85add0fac1bff1be3b5ce325dc6ce47b4eb50456101f371c305cd600a2077129",
      value: "997800000",
      ergoTree:
        "100604000e20aef39c526e0c5d9b94e4b93f03b661c8e232382a32c71e1e74b14fc45e09fbed0400040005000500d803d601e30004d602e4c6a70408d603e4c6a7050595e67201d804d604b2a5e4720100d605b2db63087204730000d606db6308a7d60799c1a7c17204d1968302019683050193c27204c2a7938c720501730193e4c672040408720293e4c672040505720393e4c67204060ec5a796830201929c998c7205029591b1720673028cb272067303000273047203720792720773057202",
      creationHeight: 96698,
      assets: [
        {
          tokenId: "aef39c526e0c5d9b94e4b93f03b661c8e232382a32c71e1e74b14fc45e09fbed",
          amount: "2"
        }
      ],
      additionalRegisters: {
        R4: "08cd038d39af8c37583609ff51c6a577efe60684119da2fbd0d75f9c72372886a58a63",
        R5: "05c0a38601"
      },
      transactionId: "7b60adae36df1faf0547c90b5a2ca27cf29eacd8018ab34a6529657330c8d935",
      index: 1,
      extension: {
        "0": "0402"
      }
    };

    const inputs = [
      {
        boxId: "d55741e4dfea148e0f930c332c1bc9526030d5cd9df744d94eafac6652ccf89d",
        value: "1000000",
        ergoTree: "0008cd03896037ee8629d957111cb584ef6fd5128e718c0f9ce3a30bc0eb4450827053ca",
        creationHeight: 97228,
        assets: [
          {
            tokenId: "f9845114906081e295e456bea7aee383ca630f442d6ed284e36ee32d2b8f82f1",
            amount: "5"
          }
        ],
        additionalRegisters: {},
        transactionId: "9282376d75d2f4246c326a29f297312dfb0b40f86fcaa97896b9b58bbdae03b4",
        index: 0,
        extension: {}
      },
      {
        boxId: "887ba2dcbed4a6003909d2b10b75cdaa10be1186e43f3ba023a4d4802d6312dc",
        value: "1000000",
        ergoTree: "0008cd03896037ee8629d957111cb584ef6fd5128e718c0f9ce3a30bc0eb4450827053ca",
        creationHeight: 97230,
        assets: [
          {
            tokenId: "aef39c526e0c5d9b94e4b93f03b661c8e232382a32c71e1e74b14fc45e09fbed",
            amount: "100"
          }
        ],
        additionalRegisters: {},
        transactionId: "17e351c617ea678a5bb0b86a37ecb00f46d4a1c9daf591f931d084693b4a3699",
        index: 0,
        extension: {}
      }
    ];

    const expectedSendingBox = {
      value: "1000000",
      ergoTree: "0008cd03896037ee8629d957111cb584ef6fd5128e718c0f9ce3a30bc0eb4450827053ca",
      creationHeight: 97238,
      assets: [
        {
          tokenId: "f9845114906081e295e456bea7aee383ca630f442d6ed284e36ee32d2b8f82f1",
          amount: "1"
        }
      ],
      additionalRegisters: {}
    };

    const expectedBabelRecreatedBox = {
      value: "995600000",
      ergoTree:
        "100604000e20aef39c526e0c5d9b94e4b93f03b661c8e232382a32c71e1e74b14fc45e09fbed0400040005000500d803d601e30004d602e4c6a70408d603e4c6a7050595e67201d804d604b2a5e4720100d605b2db63087204730000d606db6308a7d60799c1a7c17204d1968302019683050193c27204c2a7938c720501730193e4c672040408720293e4c672040505720393e4c67204060ec5a796830201929c998c7205029591b1720673028cb272067303000273047203720792720773057202",
      creationHeight: 97238,
      assets: [
        {
          tokenId: "aef39c526e0c5d9b94e4b93f03b661c8e232382a32c71e1e74b14fc45e09fbed",
          amount: "4"
        }
      ],
      additionalRegisters: {
        R4: "08cd038d39af8c37583609ff51c6a577efe60684119da2fbd0d75f9c72372886a58a63",
        R5: "05c0a38601",
        R6: "0e2085add0fac1bff1be3b5ce325dc6ce47b4eb50456101f371c305cd600a2077129"
      }
    };

    const expectedFeeBox = {
      value: "1200000",
      ergoTree:
        "1005040004000e36100204a00b08cd0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798ea02d192a39a8cc7a701730073011001020402d19683030193a38cc7b2a57300000193c2b2a57301007473027303830108cdeeac93b1a57304",
      creationHeight: 97238,
      assets: [],
      additionalRegisters: {}
    };

    const expectedChangeBox = {
      value: "2000000",
      ergoTree: "0008cd03896037ee8629d957111cb584ef6fd5128e718c0f9ce3a30bc0eb4450827053ca",
      creationHeight: 97238,
      assets: [
        {
          tokenId: "aef39c526e0c5d9b94e4b93f03b661c8e232382a32c71e1e74b14fc45e09fbed",
          amount: "98"
        },
        {
          tokenId: "f9845114906081e295e456bea7aee383ca630f442d6ed284e36ee32d2b8f82f1",
          amount: "4"
        }
      ],
      additionalRegisters: {}
    };

    const tx = new TransactionBuilder(97238)
      .from(inputs)
      .to(
        new OutputBuilder(
          "1000000",
          "0008cd03896037ee8629d957111cb584ef6fd5128e718c0f9ce3a30bc0eb4450827053ca"
        ).addTokens({
          tokenId: "f9845114906081e295e456bea7aee383ca630f442d6ed284e36ee32d2b8f82f1",
          amount: "1"
        })
      )
      .and.from(babelBox)
      .payFee("1200000")
      .sendChangeTo("0008cd03896037ee8629d957111cb584ef6fd5128e718c0f9ce3a30bc0eb4450827053ca")
      .to(
        new OutputBuilder(
          "995600000",
          "100604000e20aef39c526e0c5d9b94e4b93f03b661c8e232382a32c71e1e74b14fc45e09fbed0400040005000500d803d601e30004d602e4c6a70408d603e4c6a7050595e67201d804d604b2a5e4720100d605b2db63087204730000d606db6308a7d60799c1a7c17204d1968302019683050193c27204c2a7938c720501730193e4c672040408720293e4c672040505720393e4c67204060ec5a796830201929c998c7205029591b1720673028cb272067303000273047203720792720773057202"
        )
          .addTokens({
            tokenId: "aef39c526e0c5d9b94e4b93f03b661c8e232382a32c71e1e74b14fc45e09fbed",
            amount: "4"
          })
          .setAdditionalRegisters({
            R4: "08cd038d39af8c37583609ff51c6a577efe60684119da2fbd0d75f9c72372886a58a63",
            R5: "05c0a38601",
            R6: "0e2085add0fac1bff1be3b5ce325dc6ce47b4eb50456101f371c305cd600a2077129"
          })
      )
      .configureSelector((selector) =>
        selector.ensureInclusion((input) => input.boxId === babelBox.boxId)
      )
      .build()
      .toEIP12Object();

    expect(tx.outputs).to.deep.equal([
      expectedSendingBox,
      expectedBabelRecreatedBox,
      expectedFeeBox,
      expectedChangeBox
    ]);
  });

  it("Should build with only ERG change", () => {
    const inputs = [first(regularBoxes)];
    const inputsSum = sumBy(inputs, (x) => x.value);
    const change = inputsSum - RECOMMENDED_MIN_FEE_VALUE;

    const transaction = new TransactionBuilder(height)
      .from(inputs)
      .payFee(RECOMMENDED_MIN_FEE_VALUE)
      .sendChangeTo(a1.address)
      .build()
      .toPlainObject();

    expect(transaction.inputs).toHaveLength(inputs.length);
    expect(transaction.inputs).toEqual(
      inputs.map((input) => ({ boxId: input.boxId, extension: {} }))
    );

    expect(transaction.dataInputs).toHaveLength(0);

    expect(transaction.outputs).toHaveLength(2);
    const feeOutput = transaction.outputs[0];
    const changeOutput = transaction.outputs[1];

    expect(feeOutput.ergoTree).toBe(FEE_CONTRACT);
    expect(feeOutput.creationHeight).toBe(height);
    expect(ensureBigInt(feeOutput.value)).toBe(RECOMMENDED_MIN_FEE_VALUE);
    expect(feeOutput.assets).toHaveLength(0);
    expect(feeOutput.additionalRegisters).toEqual({});

    expect(changeOutput.ergoTree).toBe(a1.ergoTree);
    expect(changeOutput.creationHeight).toBe(height);
    expect(ensureBigInt(changeOutput.value)).toBe(change);
    expect(changeOutput.assets).toHaveLength(0);
    expect(changeOutput.additionalRegisters).toEqual({});

    expect(sumBy(transaction.outputs, (x) => ensureBigInt(x.value))).toBe(inputsSum);
  });

  it("Should build with one input only ERG change", () => {
    const inputs = [first(regularBoxes)];
    const inputsSum = sumBy(inputs, (x) => x.value);
    const change = inputsSum - RECOMMENDED_MIN_FEE_VALUE - SAFE_MIN_BOX_VALUE * 2n;

    const transaction = new TransactionBuilder(height)
      .from(inputs)
      .to([
        new OutputBuilder(SAFE_MIN_BOX_VALUE, a2.address, height + 1),
        new OutputBuilder(SAFE_MIN_BOX_VALUE, a1.ergoTree)
      ])
      .payFee(RECOMMENDED_MIN_FEE_VALUE)
      .sendChangeTo(a1.address)
      .build()
      .toPlainObject();

    expect(transaction.inputs).toHaveLength(inputs.length);
    expect(transaction.inputs).toEqual(
      inputs.map((input) => ({ boxId: input.boxId, extension: {} }))
    );

    expect(transaction.dataInputs).toHaveLength(0);

    expect(transaction.outputs).toHaveLength(4);
    const customOutputOne = transaction.outputs[0];
    const customOutputTwo = transaction.outputs[1];
    const feeOutput = transaction.outputs[2];
    const changeOutput = transaction.outputs[3];

    expect(customOutputOne.ergoTree).toBe(a2.ergoTree);
    expect(customOutputOne.creationHeight).toBe(height + 1); // should preserve height
    expect(ensureBigInt(customOutputOne.value)).toBe(SAFE_MIN_BOX_VALUE);
    expect(customOutputOne.assets).toHaveLength(0);
    expect(customOutputOne.additionalRegisters).toEqual({});

    expect(customOutputTwo.ergoTree).toBe(a1.ergoTree);
    expect(customOutputTwo.creationHeight).toBe(height);
    expect(ensureBigInt(customOutputTwo.value)).toBe(SAFE_MIN_BOX_VALUE);
    expect(customOutputTwo.assets).toHaveLength(0);
    expect(customOutputTwo.additionalRegisters).toEqual({});

    expect(feeOutput.ergoTree).toBe(FEE_CONTRACT);
    expect(feeOutput.creationHeight).toBe(height);
    expect(ensureBigInt(feeOutput.value)).toBe(RECOMMENDED_MIN_FEE_VALUE);
    expect(feeOutput.assets).toHaveLength(0);
    expect(feeOutput.additionalRegisters).toEqual({});

    expect(changeOutput.ergoTree).toBe(a1.ergoTree);
    expect(changeOutput.creationHeight).toBe(height);
    expect(ensureBigInt(changeOutput.value)).toBe(change);
    expect(changeOutput.assets).toHaveLength(0);
    expect(changeOutput.additionalRegisters).toEqual({});

    expect(sumBy(transaction.outputs, (x) => ensureBigInt(x.value))).toBe(inputsSum);
  });

  it("Should build with multiple inputs and tokens with change", () => {
    const boxes = regularBoxes.filter((input) =>
      [
        "3e67b4be7012956aa369538b46d751a4ad0136138760553d5400a10153046e52",
        "e56847ed19b3dc6b72828fcfb992fdf7310828cf291221269b7ffc72fd66706e",
        "490148afdc36f5459bbfd84922a446abea9a1077e031822f377b0ff3a6e467e3"
      ].includes(input.boxId)
    );

    const transaction = new TransactionBuilder(height)
      .from(boxes)
      .withDataFrom(manyTokensBoxes[0])
      .to(
        new OutputBuilder(SAFE_MIN_BOX_VALUE, a2.address).addTokens({
          tokenId: "007fd64d1ee54d78dd269c8930a38286caa28d3f29d27cadcb796418ab15c283",
          amount: 100n
        })
      )
      .payFee(RECOMMENDED_MIN_FEE_VALUE)
      .sendChangeTo(a1.address)
      .build();

    expect(transaction.inputs).toHaveLength(2);
    expect(transaction.dataInputs).toHaveLength(1);
    expect(transaction.dataInputs[0].boxId).toBe(manyTokensBoxes[0].boxId);
    expect(transaction.outputs).toHaveLength(3);

    const customOutput = transaction.outputs[0];
    const feeOutput = transaction.outputs[1];
    const changeOutput = transaction.outputs[2];

    expect(customOutput.ergoTree).toBe(a2.ergoTree);
    expect(customOutput.creationHeight).toBe(height);
    expect(customOutput.value).toBe(SAFE_MIN_BOX_VALUE);
    expect(customOutput.assets).toEqual([
      {
        tokenId: "007fd64d1ee54d78dd269c8930a38286caa28d3f29d27cadcb796418ab15c283",
        amount: 100n
      }
    ]);
    expect(customOutput.additionalRegisters).toEqual({});

    expect(feeOutput.ergoTree).toBe(FEE_CONTRACT);
    expect(feeOutput.creationHeight).toBe(height);
    expect(feeOutput.value).toBe(RECOMMENDED_MIN_FEE_VALUE);
    expect(feeOutput.assets).toHaveLength(0);
    expect(feeOutput.additionalRegisters).toEqual({});

    expect(changeOutput.ergoTree).toBe(a1.ergoTree);
    expect(changeOutput.creationHeight).toBe(height);
    expect(changeOutput.value).toBe(67498900000n);
    expect(changeOutput.assets).toEqual([
      {
        tokenId: "007fd64d1ee54d78dd269c8930a38286caa28d3f29d27cadcb796418ab15c283",
        amount: 9900n
      }
    ]);
    expect(changeOutput.additionalRegisters).toEqual({});
  });

  it("Should build with multiple inputs and tokens with change and input inclusion insurance", () => {
    const boxes = regularBoxes.filter((input) =>
      [
        "3e67b4be7012956aa369538b46d751a4ad0136138760553d5400a10153046e52",
        "e56847ed19b3dc6b72828fcfb992fdf7310828cf291221269b7ffc72fd66706e",
        "2555e34138d276905fe0bc19240bbeca10f388a71f7b4d2f65a7d0bfd23c846d"
      ].includes(input.boxId)
    );
    const boxId = "2555e34138d276905fe0bc19240bbeca10f388a71f7b4d2f65a7d0bfd23c846d";
    const transaction = new TransactionBuilder(height)
      .from(boxes)
      .to(
        new OutputBuilder(500000000n, a2.address).addTokens({
          tokenId: "007fd64d1ee54d78dd269c8930a38286caa28d3f29d27cadcb796418ab15c283",
          amount: 180n
        })
      )
      .eject(({ selection }) =>
        selection((selector) => selector.ensureInclusion((input) => input.boxId === boxId))
      )
      .payFee(RECOMMENDED_MIN_FEE_VALUE)
      .sendChangeTo(a1.address)
      .build()
      .toPlainObject();

    expect(transaction.inputs).toEqual([
      {
        boxId: "2555e34138d276905fe0bc19240bbeca10f388a71f7b4d2f65a7d0bfd23c846d",
        extension: {}
      },
      {
        boxId: "3e67b4be7012956aa369538b46d751a4ad0136138760553d5400a10153046e52",
        extension: {}
      }
    ]);
    expect(transaction.inputs).toHaveLength(2);
    expect(transaction.dataInputs).toHaveLength(0);
    expect(transaction.outputs).toHaveLength(3);
    const customOutput = transaction.outputs[0];
    const feeOutput = transaction.outputs[1];
    const changeOutput = transaction.outputs[2];

    expect(customOutput.ergoTree).toBe(a2.ergoTree);
    expect(customOutput.creationHeight).toBe(height);
    expect(customOutput.value).toBe("500000000");
    expect(customOutput.assets).toEqual([
      {
        tokenId: "007fd64d1ee54d78dd269c8930a38286caa28d3f29d27cadcb796418ab15c283",
        amount: "180"
      }
    ]);
    expect(customOutput.additionalRegisters).toEqual({});

    expect(feeOutput.ergoTree).toBe(FEE_CONTRACT);
    expect(feeOutput.creationHeight).toBe(height);
    expect(feeOutput.value).toBe(RECOMMENDED_MIN_FEE_VALUE.toString());
    expect(feeOutput.assets).toHaveLength(0);
    expect(feeOutput.additionalRegisters).toEqual({});

    expect(changeOutput.ergoTree).toBe(a1.ergoTree);
    expect(changeOutput.creationHeight).toBe(height);
    expect(changeOutput.value).toBe("499900000");
    expect(changeOutput.assets).toEqual([
      {
        tokenId: "0cd8c9f416e5b1ca9f986a7f10a84191dfb85941619e49e53c0dc30ebf83324b",
        amount: "10"
      },
      {
        tokenId: "007fd64d1ee54d78dd269c8930a38286caa28d3f29d27cadcb796418ab15c283",
        amount: "9820"
      }
    ]);
    expect(changeOutput.additionalRegisters).toEqual({});
  });

  it("Should build with min box value estimation", () => {
    const transaction = new TransactionBuilder(height)
      .from(manyTokensBoxes)
      .to(
        new OutputBuilder(estimateMinBoxValue(), a2.address)
          .addTokens({
            tokenId: "31d6f93435540f52f067efe2c5888b8d4c4418a4fd28156dd834102c8336a804",
            amount: 1n
          })
          .addTokens({
            tokenId: "8565b6d9b72d0cb8ca052f7e5b8cdf32905333b9e026162e3a6d585ae78e697b",
            amount: 1n
          })
      )
      .payFee(RECOMMENDED_MIN_FEE_VALUE)
      .sendChangeTo(a1.address)
      .build();

    expect(first(transaction.outputs).value).toBe(52200n);
  });

  it("Should produce multiple change boxes and run multiple input selections if necessary", () => {
    const transaction = new TransactionBuilder(height)
      .from(manyTokensBoxes)
      .to(
        new OutputBuilder(2200000n, a2.address)
          .addTokens({
            tokenId: "31d6f93435540f52f067efe2c5888b8d4c4418a4fd28156dd834102c8336a804",
            amount: 1n
          })
          .addTokens({
            tokenId: "8565b6d9b72d0cb8ca052f7e5b8cdf32905333b9e026162e3a6d585ae78e697b",
            amount: 1n
          })
      )
      .payFee(RECOMMENDED_MIN_FEE_VALUE * 2n)
      .sendChangeTo(a1.address)
      .build();

    expect(sumBy(manyTokensBoxes, (x) => ensureBigInt(x.value))).toBe(
      sumBy(transaction.outputs, (x) => ensureBigInt(x.value))
    );
    expect(transaction.inputs).toHaveLength(3);
    expect(transaction.dataInputs).toHaveLength(0);
    expect(transaction.outputs).toHaveLength(5);
    const customOutput = transaction.outputs[0];
    const feeOutput = transaction.outputs[1];
    const change1 = transaction.outputs[2];
    const change2 = transaction.outputs[3];
    const change3 = transaction.outputs[4];

    expect(customOutput.ergoTree).toBe(a2.ergoTree);
    expect(customOutput.creationHeight).toBe(height);
    expect(customOutput.value).toBe(2200000n);
    expect(customOutput.assets).toEqual([
      {
        tokenId: "31d6f93435540f52f067efe2c5888b8d4c4418a4fd28156dd834102c8336a804",
        amount: 1n
      },
      {
        tokenId: "8565b6d9b72d0cb8ca052f7e5b8cdf32905333b9e026162e3a6d585ae78e697b",
        amount: 1n
      }
    ]);
    expect(customOutput.additionalRegisters).toEqual({});

    expect(feeOutput.ergoTree).toBe(FEE_CONTRACT);
    expect(feeOutput.creationHeight).toBe(height);
    expect(feeOutput.value).toBe(RECOMMENDED_MIN_FEE_VALUE * 2n);
    expect(feeOutput.assets).toHaveLength(0);
    expect(feeOutput.additionalRegisters).toEqual({});

    expect(change1.ergoTree).toBe(a1.ergoTree);
    expect(change1.creationHeight).toBe(height);
    expect(change1.value).toBe(3358208n);
    expect(change1.assets).toHaveLength(MAX_TOKENS_PER_BOX);
    expect(change1.additionalRegisters).toEqual({});

    expect(change2.ergoTree).toBe(a1.ergoTree);
    expect(change2.creationHeight).toBe(height);
    expect(change2.value).toBe(_estimateBoxValue(change2.toCandidate()));
    expect(change2.assets).toHaveLength(MAX_TOKENS_PER_BOX);
    expect(change2.additionalRegisters).toEqual({});

    expect(change3.ergoTree).toBe(a1.ergoTree);
    expect(change3.creationHeight).toBe(height);
    expect(change3.value).toBe(_estimateBoxValue(change3.toCandidate()));
    expect(change3.assets).toHaveLength(72);
    expect(change3.additionalRegisters).toEqual({});
  });

  function _estimateBoxValue(box: BoxCandidate<Amount>, valuePerByte = BOX_VALUE_PER_BYTE) {
    return BigInt(estimateBoxSize(box)) * valuePerByte;
  }

  it("Should produce multiple change boxes based on maxTokensPerChangeBox param", () => {
    const tokensPerBox = 2;

    const transaction = new TransactionBuilder(height)
      .from(regularBoxes)
      .sendChangeTo(a1.address)
      .configureSelector((selector) => selector.ensureInclusion((i) => some(i.assets)))
      .configure((settings) => settings.setMaxTokensPerChangeBox(tokensPerBox))
      .build();

    expect(transaction.inputs).toHaveLength(4);
    expect(transaction.dataInputs).toHaveLength(0);
    expect(transaction.outputs).toHaveLength(11);

    for (let i = 0; i < transaction.outputs.length; i++) {
      if (i < transaction.outputs.length - 1) {
        expect(transaction.outputs[i].assets).toHaveLength(tokensPerBox);
      } else {
        expect(transaction.outputs[i].assets.length <= tokensPerBox).toBeTruthy();
      }

      if (i > 0) {
        expect(transaction.outputs[i].value).toBe(
          _estimateBoxValue(transaction.outputs[i].toCandidate())
        );
      }
    }
  });

  it("Should produce multiple change boxes based on maxTokensPerChangeBox param with equal tokens", () => {
    const tokensPerBox = 3;

    const transaction = new TransactionBuilder(height)
      .from(regularBoxes)
      .sendChangeTo(a1.address)
      .configureSelector((selector) => selector.ensureInclusion((i) => some(i.assets)))
      .configure((settings) => settings.setMaxTokensPerChangeBox(tokensPerBox))
      .build();

    expect(transaction.inputs).toHaveLength(4);
    expect(transaction.dataInputs).toHaveLength(0);
    expect(transaction.outputs).toHaveLength(7);

    for (let i = 0; i < transaction.outputs.length; i++) {
      expect(transaction.outputs[i].assets).toHaveLength(tokensPerBox);

      if (i > 0) {
        expect(transaction.outputs[i].value).toBe(
          _estimateBoxValue(transaction.outputs[i].toCandidate())
        );
      }
    }
  });

  it("Should ensure inclusion and preserver the order or inputs", () => {
    const anotherInput = mockUTxO({ ergoTree: a1.ergoTree });
    const transaction = new TransactionBuilder(height)
      .from(manyTokensBoxes, { ensureInclusion: true })
      .and.from(regularBoxes)
      .and.from(anotherInput, { ensureInclusion: true })
      .sendChangeTo(a1.address)
      .build();

    const expectedInputs = [...manyTokensBoxes, anotherInput];
    expect(transaction.inputs).to.have.length(expectedInputs.length);
    for (let i = 0; i < transaction.inputs.length; i++) {
      expect(transaction.inputs[i].boxId).to.be.equal(expectedInputs[i].boxId);
    }
  });

  it("Should produce multiple change boxes based on maxTokensPerChangeBox and isolate erg in a exclusive box ", () => {
    const tokensPerBox = 3;

    const transaction = new TransactionBuilder(height)
      .from(regularBoxes)
      .sendChangeTo(a1.address)
      .configureSelector((selector) => selector.ensureInclusion((i) => some(i.assets)))
      .configure((settings) => settings.setMaxTokensPerChangeBox(tokensPerBox).isolateErgOnChange())
      .build();

    expect(transaction.inputs).toHaveLength(4);
    expect(transaction.dataInputs).toHaveLength(0);
    expect(transaction.outputs).toHaveLength(8);

    const [firstChange] = transaction.outputs;
    expect(firstChange.value).toBe(1390599941n);
    expect(firstChange.assets).toHaveLength(0);

    for (let i = 1; i < transaction.outputs.length; i++) {
      expect(transaction.outputs[i].assets).toHaveLength(tokensPerBox);
      expect(transaction.outputs[i].value).toBe(
        _estimateBoxValue(transaction.outputs[i].toCandidate())
      );
    }
  });
  it("Should produce token change boxes using custom valuePerByte", () => {
    const tokensPerBox = 3;
    const transaction = new TransactionBuilder(height)
      .from(regularBoxes)
      .sendChangeTo(a1.address)
      .configureSelector((selector) => selector.ensureInclusion((i) => some(i.assets)))
      .configure((settings) => {
        settings.setMaxTokensPerChangeBox(tokensPerBox).isolateErgOnChange().setValuePerByte(500n);
      })
      .build();

    expect(transaction.inputs).toHaveLength(4);
    expect(transaction.dataInputs).toHaveLength(0);
    expect(transaction.outputs).toHaveLength(8);

    const [firstChange] = transaction.outputs;
    expect(firstChange.assets).toHaveLength(0);

    for (let i = 1; i < transaction.outputs.length; i++) {
      expect(transaction.outputs[i].assets).toHaveLength(tokensPerBox);
      expect(transaction.outputs[i].value).toBe(
        _estimateBoxValue(transaction.outputs[i].toCandidate(), 500n)
      );
    }
  });
  it("Should select more inputs when custom valuePerByte requires higher change value", () => {
    const targetBoxId = "2555e34138d276905fe0bc19240bbeca10f388a71f7b4d2f65a7d0bfd23c846d";
    const inputs = regularBoxes.filter((box) =>
      [
        "3e67b4be7012956aa369538b46d751a4ad0136138760553d5400a10153046e52",
        "e56847ed19b3dc6b72828fcfb992fdf7310828cf291221269b7ffc72fd66706e",
        targetBoxId
      ].includes(box.boxId)
    );
    const output = new OutputBuilder(999840000n, a2.address).addTokens({
      tokenId: "007fd64d1ee54d78dd269c8930a38286caa28d3f29d27cadcb796418ab15c283",
      amount: 180n
    });

    const defaultTx = new TransactionBuilder(height)
      .from(inputs)
      .to(output)
      .payFee(RECOMMENDED_MIN_FEE_VALUE)
      .sendChangeTo(a1.address)
      .configureSelector((selector) => selector.ensureInclusion((box) => box.boxId === targetBoxId))
      .build();

    expect(defaultTx.inputs).toHaveLength(2);

    const customTx = new TransactionBuilder(height)
      .from(inputs)
      .to(output)
      .payFee(RECOMMENDED_MIN_FEE_VALUE)
      .sendChangeTo(a1.address)
      .configureSelector((selector) => selector.ensureInclusion((box) => box.boxId === targetBoxId))
      .configure((s) => s.setValuePerByte(1000n))
      .build();

    expect(customTx.inputs).toHaveLength(3);
  });

  it("Should build in EIP-12 format", () => {
    const transaction = new TransactionBuilder(height)
      .from(regularBoxes)
      .withDataFrom(regularBoxes[1])
      .to(new OutputBuilder(SAFE_MIN_BOX_VALUE, a2.address))
      .payMinFee()
      .sendChangeTo(a1.address)
      .build()
      .toEIP12Object();

    expect(transaction.inputs).toEqual([
      {
        additionalRegisters: {},
        assets: [],
        boxId: "e56847ed19b3dc6b72828fcfb992fdf7310828cf291221269b7ffc72fd66706e",
        creationHeight: 284761,
        ergoTree:
          "100204a00b08cd021dde34603426402615658f1d970cfa7c7bd92ac81a8b16eeebff264d59ce4604ea02d192a39a8cc7a70173007301",
        extension: {},
        index: 1,
        transactionId: "9148408c04c2e38a6402a7950d6157730fa7d49e9ab3b9cadec481d7769918e9",
        value: "67500000000"
      }
    ]);

    expect(transaction.dataInputs).toEqual([
      {
        additionalRegisters: {
          R4: "110780f0b252a4048088bdfa9e60808c8d9e0200c80180f8efcc9f60",
          R5: "0e20aae3684e4e7c78c8d8e62f866345bd5c70543ac73f4a06142292f0693c9bdd60"
        },
        assets: [
          {
            amount: "226642336",
            tokenId: "007fd64d1ee54d78dd269c8930a38286caa28d3f29d27cadcb796418ab15c283"
          }
        ],
        boxId: "a2c9821f5c2df9c320f17136f043b33f7716713ab74c84d687885f9dd39d2c8a",
        creationHeight: 805063,
        ergoTree:
          "1012040204000404040004020406040c0408040a050004000402040204000400040404000400d812d601b2a4730000d602e4c6a7050ed603b2db6308a7730100d6048c720302d605db6903db6503fed606e4c6a70411d6079d997205b27206730200b27206730300d608b27206730400d609b27206730500d60a9972097204d60b95917205b272067306009d9c7209b27206730700b272067308007309d60c959272077208997209720a999a9d9c7207997209720b7208720b720ad60d937204720cd60e95720db2a5730a00b2a5730b00d60fdb6308720ed610b2720f730c00d6118c720301d612b2a5730d00d1eded96830201aedb63087201d901134d0e938c721301720293c5b2a4730e00c5a79683050193c2720ec2720193b1720f730f938cb2720f731000017202938c7210017211938c721002720cec720dd801d613b2db630872127311009683060193c17212c1a793c27212c2a7938c7213017211938c721302997204720c93e4c67212050e720293e4c6721204117206",
        index: 0,
        transactionId: "f82fa15166d787c275a6a5ab29983f6386571c63e50c73c1af7cba184f85ef23",
        value: "1000000"
      }
    ]);
  });

  it("Should fail if invalid inputs are used", () => {
    const tx = new TransactionBuilder(height)
      .from(invalidBoxes)
      .to(new OutputBuilder(SAFE_MIN_BOX_VALUE, a1.address))
      .payFee(RECOMMENDED_MIN_FEE_VALUE)
      .sendChangeTo(a2.ergoTree);

    expect(() => {
      tx.build();
    }).toThrow(InvalidInput);
  });

  it("Should preserve inputs extension", () => {
    const input = new ErgoUnsignedInput(regularBoxes[0]);
    input.setContextExtension({ 0: "0580c0fc82aa02" });

    const unsignedTransaction = new TransactionBuilder(height)
      .from(regularBoxes[1])
      .and.from(input)
      .configureSelector((selector) => selector.ensureInclusion((input) => input.value > 0n))
      .payFee(RECOMMENDED_MIN_FEE_VALUE)
      .sendChangeTo(a2.ergoTree);

    expect(unsignedTransaction.inputs).toHaveLength(2);
    expect(unsignedTransaction.inputs.toArray()[1]).toBe(input);
    expect(unsignedTransaction.inputs.toArray()[1].extension).toEqual({
      0: "0580c0fc82aa02"
    });
  });

  it("Should account for exact token change box size during input selection", () => {
    const tokenId = "1fd6e032e8476c4aa54c18c1a308dce83940e8f4a28f576440513ed7326ad489";
    const exactMinTokenChange = 40320n;
    const shortInput = mockUTxO({
      value: SAFE_MIN_BOX_VALUE + exactMinTokenChange - 720n,
      ergoTree: a1.ergoTree,
      assets: [{ tokenId, amount: 100n }]
    });
    const extraInput = mockUTxO({
      value: SAFE_MIN_BOX_VALUE,
      ergoTree: a1.ergoTree
    });

    expect(() =>
      new TransactionBuilder(height)
        .from(shortInput)
        .to(new OutputBuilder(SAFE_MIN_BOX_VALUE, a2.address))
        .sendChangeTo(a1.address)
        .build()
    ).toThrow(InsufficientInputs);

    const txWithExtra = new TransactionBuilder(height)
      .from([shortInput, extraInput])
      .to(new OutputBuilder(SAFE_MIN_BOX_VALUE, a2.address))
      .sendChangeTo(a1.address)
      .build();

    expect(txWithExtra.inputs).toHaveLength(2);
    expect(txWithExtra.burning).toEqual({ nanoErgs: 0n, tokens: [] });
    expect(sumBy(txWithExtra.outputs, (x) => x.value)).toBe(shortInput.value + extraInput.value);

    const exactInput = mockUTxO({
      value: SAFE_MIN_BOX_VALUE + exactMinTokenChange,
      ergoTree: a1.ergoTree,
      assets: [{ tokenId, amount: 100n }]
    });

    const txExact = new TransactionBuilder(height)
      .from(exactInput)
      .to(new OutputBuilder(SAFE_MIN_BOX_VALUE, a2.address))
      .sendChangeTo(a1.address)
      .build();

    expect(txExact.inputs).toHaveLength(1);
    expect(txExact.change).toHaveLength(1);
    expect(txExact.change[0].value).toBe(exactMinTokenChange);
    expect(txExact.burning).toEqual({ nanoErgs: 0n, tokens: [] });
  });

  it("Should enforce minimum box value for ERG-only change boxes", () => {
    const minErgChange = 28440n;
    const dustInput = mockUTxO({
      value: SAFE_MIN_BOX_VALUE + 10000n,
      ergoTree: a1.ergoTree
    });
    const extraInput = mockUTxO({
      value: SAFE_MIN_BOX_VALUE,
      ergoTree: a1.ergoTree
    });

    expect(() =>
      new TransactionBuilder(height)
        .from(dustInput)
        .to(new OutputBuilder(SAFE_MIN_BOX_VALUE, a2.address))
        .sendChangeTo(a1.address)
        .build()
    ).toThrow(InsufficientInputs);

    const txWithExtra = new TransactionBuilder(height)
      .from([dustInput, extraInput])
      .to(new OutputBuilder(SAFE_MIN_BOX_VALUE, a2.address))
      .sendChangeTo(a1.address)
      .build();

    expect(txWithExtra.inputs).toHaveLength(2);
    expect(txWithExtra.change).toHaveLength(1);
    expect(txWithExtra.change[0].value).toBe(1010000n);
    expect(txWithExtra.change[0].value).toBeGreaterThanOrEqual(minErgChange);
    expect(txWithExtra.burning).toEqual({ nanoErgs: 0n, tokens: [] });

    const exactInput = mockUTxO({
      value: SAFE_MIN_BOX_VALUE,
      ergoTree: a1.ergoTree
    });

    const txExactZeroChange = new TransactionBuilder(height)
      .from([exactInput, extraInput])
      .to(new OutputBuilder(SAFE_MIN_BOX_VALUE, a2.address))
      .sendChangeTo(a1.address)
      .build();

    expect(txExactZeroChange.inputs).toHaveLength(1);
    expect(txExactZeroChange.outputs).toHaveLength(1);
    expect(txExactZeroChange.change).toHaveLength(0);
  });

  it("Should enforce minimum box value for ERG-only change boxes using custom valuePerByte", () => {
    const valuePerByte = 1000n;
    const changeValue = 50000n; // enough for the default value per byte, but not for the custom one
    const input = mockUTxO({ value: SAFE_MIN_BOX_VALUE + changeValue, ergoTree: a1.ergoTree });
    const extraInput = mockUTxO({ value: SAFE_MIN_BOX_VALUE, ergoTree: a1.ergoTree });

    const build = (inputs: (typeof input)[], customValuePerByte?: bigint) =>
      new TransactionBuilder(height)
        .from(inputs)
        .to(new OutputBuilder(SAFE_MIN_BOX_VALUE, a2.address))
        .sendChangeTo(a1.address)
        .configure((settings) => {
          if (customValuePerByte) settings.setValuePerByte(customValuePerByte);
        })
        .build();

    const defaultTx = build([input, extraInput]);
    expect(defaultTx.inputs).toHaveLength(1);
    expect(defaultTx.change).toHaveLength(1);
    expect(defaultTx.change[0].value).toBe(changeValue);

    expect(() => build([input], valuePerByte)).toThrow(InsufficientInputs);

    const customTx = build([input, extraInput], valuePerByte);
    expect(customTx.inputs).toHaveLength(2);
    expect(customTx.change).toHaveLength(1);
    expect(customTx.change[0].assets).toHaveLength(0);
    expect(customTx.change[0].value).toBe(SAFE_MIN_BOX_VALUE + changeValue);
    expect(customTx.burning).toEqual({ nanoErgs: 0n, tokens: [] });
  });

  describe("Minimum box value of explicit outputs", () => {
    const input = mockUTxO({ value: SAFE_MIN_BOX_VALUE * 100n, ergoTree: a1.ergoTree });
    const buildTo = (value: bigint, configure: ConfigureCallback = () => {}) =>
      new TransactionBuilder(height)
        .from(input)
        .to([
          new OutputBuilder(SAFE_MIN_BOX_VALUE, a2.address),
          new OutputBuilder(value, a2.address)
        ])
        .sendChangeTo(a1.address)
        .payMinFee()
        .configure(configure)
        .build();

    // exact serialized size of the second output, when holding a value encoded in 3 bytes
    const size = BigInt(serializeBox(buildTo(SAFE_MIN_BOX_VALUE).outputs[1]).length);
    const minValue = size * BOX_VALUE_PER_BYTE;

    it("Should throw if an output holds less than the minimum value", () => {
      let error: unknown;
      try {
        buildTo(2n);
      } catch (e) {
        error = e;
      }

      expect(error).toBeInstanceOf(InsufficientBoxValue);
      // 2n is encoded in a single byte, instead of 3
      expect(error).toMatchObject({
        index: 1,
        value: 2n,
        minValue: (size - 2n) * BOX_VALUE_PER_BYTE
      });
    });

    it("Should accept the exact minimum value and reject 1 nanoERG less", () => {
      expect(buildTo(minValue).outputs[1].value).toBe(minValue);
      expect(() => buildTo(minValue - 1n)).toThrow(InsufficientBoxValue);
    });

    it("Should use custom valuePerByte", () => {
      const customValue = size * 500n;

      expect(() => buildTo(minValue, (s) => s.setValuePerByte(500n))).toThrow(InsufficientBoxValue);
      expect(buildTo(customValue, (s) => s.setValuePerByte(500n)).outputs[1].value).toBe(
        customValue
      );
    });

    it("Should enforce the minimum value for the fee output", () => {
      const builder = new TransactionBuilder(height)
        .from(input)
        .sendChangeTo(a1.address)
        .payFee(1n);

      expect(() => builder.build()).toThrow(InsufficientBoxValue);
    });

    it("Should accept estimated minimum values", () => {
      const tx = new TransactionBuilder(height)
        .from(input)
        .to(new OutputBuilder(estimateMinBoxValue(), a2.address).mintToken({ amount: 100n }))
        .sendChangeTo(a1.address)
        .build();

      expect(tx.outputs).toHaveLength(2);
    });

    it("Should allow dust outputs if explicitly configured", () => {
      const tx = buildTo(2n, (settings) => settings.allowDustOutputs());

      expect(tx.outputs[1].value).toBe(2n);
    });
  });

  it("Should enforce minimum box value for isolated ERG change boxes", () => {
    const tokenId = "1fd6e032e8476c4aa54c18c1a308dce83940e8f4a28f576440513ed7326ad489";
    const exactMinTokenChange = 40320n;
    const minErgChange = 28440n;

    const dustIsolatedInput = mockUTxO({
      value: SAFE_MIN_BOX_VALUE + exactMinTokenChange + 1000n,
      ergoTree: a1.ergoTree,
      assets: [{ tokenId, amount: 100n }]
    });
    const extraInput = mockUTxO({
      value: SAFE_MIN_BOX_VALUE,
      ergoTree: a1.ergoTree
    });

    expect(() =>
      new TransactionBuilder(height)
        .from(dustIsolatedInput)
        .to(new OutputBuilder(SAFE_MIN_BOX_VALUE, a2.address))
        .sendChangeTo(a1.address)
        .configure((settings) => settings.isolateErgOnChange())
        .build()
    ).toThrow(InsufficientInputs);

    const txWithExtra = new TransactionBuilder(height)
      .from([dustIsolatedInput, extraInput])
      .to(new OutputBuilder(SAFE_MIN_BOX_VALUE, a2.address))
      .sendChangeTo(a1.address)
      .configure((settings) => settings.isolateErgOnChange())
      .build();

    expect(txWithExtra.inputs).toHaveLength(2);
    expect(txWithExtra.change).toHaveLength(2);
    expect(txWithExtra.change[0].assets).toHaveLength(0);
    expect(txWithExtra.change[0].value).toBe(1001000n);
    expect(txWithExtra.change[0].value).toBeGreaterThanOrEqual(minErgChange);
    expect(txWithExtra.change[1].value).toBe(exactMinTokenChange);
    expect(txWithExtra.burning).toEqual({ nanoErgs: 0n, tokens: [] });

    const exactTokenInput = mockUTxO({
      value: SAFE_MIN_BOX_VALUE + exactMinTokenChange,
      ergoTree: a1.ergoTree,
      assets: [{ tokenId, amount: 100n }]
    });

    const txExactTokens = new TransactionBuilder(height)
      .from(exactTokenInput)
      .to(new OutputBuilder(SAFE_MIN_BOX_VALUE, a2.address))
      .sendChangeTo(a1.address)
      .configure((settings) => settings.isolateErgOnChange())
      .build();

    expect(txExactTokens.inputs).toHaveLength(1);
    expect(txExactTokens.change).toHaveLength(1);
    expect(txExactTokens.change[0].value).toBe(exactMinTokenChange);
    expect(txExactTokens.change[0].assets).toEqual([{ tokenId, amount: 100n }]);
  });

  it("Should fail when building without outputs or selected inputs", () => {
    expect(() => new TransactionBuilder(height).build()).toThrow(
      new MalformedTransaction("at least one input is required.")
    );

    expect(() => new TransactionBuilder(height).from(regularBoxes).build()).toThrow(
      MalformedTransaction
    );

    expect(() =>
      new TransactionBuilder(height).from(regularBoxes).sendChangeTo(a1.address).build()
    ).toThrow(MalformedTransaction);

    expect(() =>
      new TransactionBuilder(height).from(first(regularBoxes), { ensureInclusion: true }).build()
    ).toThrow(new MalformedTransaction("at least one output is required."));
  });

  it("Should build with creation height zero and estimate min box value", () => {
    const tx = new TransactionBuilder(0)
      .from(first(regularBoxes))
      .to(new OutputBuilder(estimateMinBoxValue(), a2.address))
      .sendChangeTo(a1.address)
      .build();

    expect(tx.outputs[0].creationHeight).toBe(0);
    expect(tx.outputs[0].value).toBe(27720n);
    expect(tx.outputs[1].creationHeight).toBe(0);
    expect(tx.burning).toEqual({ nanoErgs: 0n, tokens: [] });
  });

  it("Should not mutate output creation height across repeated builds", () => {
    const output = new OutputBuilder(SAFE_MIN_BOX_VALUE, a2.address);
    const builder = new TransactionBuilder(height)
      .from(first(regularBoxes))
      .to(output)
      .payMinFee()
      .sendChangeTo(a1.address);

    const tx1 = builder.build();
    expect(tx1.outputs[0].creationHeight).toBe(height);
    expect(output.creationHeight).toBeUndefined();

    const tx2 = builder.atHeight(height + 10).build();
    expect(tx2.outputs[0].creationHeight).toBe(height + 10);
    expect(output.creationHeight).toBeUndefined();
  });

  it("Should fail with InsufficientInputs if output value increases after selection", () => {
    let calls = 0;
    const estimator = () => {
      calls++;
      return calls === 1 ? SAFE_MIN_BOX_VALUE : SAFE_MIN_BOX_VALUE + 1000n;
    };

    const input = mockUTxO({ value: SAFE_MIN_BOX_VALUE, ergoTree: a1.ergoTree });
    const builder = new TransactionBuilder(height)
      .from(input)
      .to(new OutputBuilder(estimator, a1.address));

    expect(() => builder.build()).toThrow(InsufficientInputs);
  });
});

describe("Token minting", () => {
  it("Should use first input boxId as minted tokenId", () => {
    const transaction = new TransactionBuilder(height)
      .from(regularBoxes)
      .to(
        new OutputBuilder(SAFE_MIN_BOX_VALUE, a1.address).mintToken({
          amount: 100n,
          name: "TestToken",
          decimals: 4,
          description: "Description test"
        })
      )

      .sendChangeTo(a1.address)
      .payMinFee()
      .build();

    const mintingBox = transaction.outputs[0];
    expect(mintingBox.assets).toEqual([{ tokenId: transaction.inputs[0].boxId, amount: 100n }]);
    expect(mintingBox.additionalRegisters).toEqual({
      R4: "0e0954657374546f6b656e",
      R5: "0e104465736372697074696f6e2074657374",
      R6: "0e0134"
    });
  });

  it("Should mint setting a the tokenId", () => {
    const input = first(regularBoxes);

    const transaction = new TransactionBuilder(height)
      .from(input)
      .to(
        new OutputBuilder(SAFE_MIN_BOX_VALUE, a1.address).mintToken({
          tokenId: input.boxId,
          amount: 100n,
          name: "TestToken"
        })
      )
      .sendChangeTo(a1.address)
      .payMinFee()
      .build();

    const mintingBox = transaction.outputs[0];
    expect(mintingBox.assets).toEqual([{ tokenId: input.boxId, amount: 100n }]);
  });

  it("Should mint and transfer other tokens in the same box", () => {
    const transaction = new TransactionBuilder(height)
      .from(regularBoxes)
      .to(
        new OutputBuilder(SAFE_MIN_BOX_VALUE, a1.address)
          .mintToken({
            amount: 100n,
            name: "Test"
          })
          .addTokens({
            tokenId: "007fd64d1ee54d78dd269c8930a38286caa28d3f29d27cadcb796418ab15c283",
            amount: 1n
          })
      )

      .sendChangeTo(a1.address)
      .payMinFee()
      .build();

    const mintingBox = transaction.outputs[0];
    expect(mintingBox.assets).toEqual([
      { tokenId: transaction.inputs[0].boxId, amount: 100n },
      {
        tokenId: "007fd64d1ee54d78dd269c8930a38286caa28d3f29d27cadcb796418ab15c283",
        amount: 1n
      }
    ]);
  });

  it("Should fail if trying to mint more than one token", () => {
    const builder = new TransactionBuilder(height)
      .from(regularBoxes)
      .to([
        new OutputBuilder(SAFE_MIN_BOX_VALUE, a1.address).mintToken({
          name: "token1",
          amount: 1n
        }),
        new OutputBuilder(SAFE_MIN_BOX_VALUE, a2.address).mintToken({
          name: "token2",
          amount: 1n
        })
      ])
      .sendChangeTo(a1.address);

    expect(() => builder.build()).to.throw(
      "Malformed transaction: only one token can be minted per transaction."
    );
  });

  it("Should account for EIP-4 registers when estimating min box value for minting", () => {
    const input = mockUTxO({ value: 5000000n, ergoTree: a1.ergoTree });
    const mintOutput = new OutputBuilder(estimateMinBoxValue(), a1.address).mintToken({
      amount: 100n,
      name: "TestToken",
      decimals: 4,
      description: "Description test"
    });

    const tx = new TransactionBuilder(height)
      .from(input)
      .to(mintOutput)
      .sendChangeTo(a1.address)
      .payMinFee()
      .build();

    expect(tx.outputs[0].value).toBe(51840n);
    expect(tx.outputs[2].value).toBe(input.value - 51840n - RECOMMENDED_MIN_FEE_VALUE);
    expect(sumBy(tx.outputs, (x) => x.value)).toBe(input.value);
    expect(tx.burning).toEqual({ nanoErgs: 0n, tokens: [] });
    expect(mintOutput.additionalRegisters).toEqual({});
    expect(mintOutput.creationHeight).toBeUndefined();

    const defaultMetaTx = new TransactionBuilder(height)
      .from(input)
      .to(new OutputBuilder(estimateMinBoxValue(), a1.address).mintToken({ amount: 100n }))
      .sendChangeTo(a1.address)
      .payMinFee()
      .build();

    expect(defaultMetaTx.outputs[0].value).toBe(42840n);
    expect(defaultMetaTx.burning).toEqual({ nanoErgs: 0n, tokens: [] });

    const customRegTx = new TransactionBuilder(height)
      .from(input)
      .to(
        new OutputBuilder(estimateMinBoxValue(), a1.address)
          .mintToken({ amount: 100n, name: "TestToken" })
          .setAdditionalRegisters({ R4: "0e00" })
      )
      .sendChangeTo(a1.address)
      .payMinFee()
      .build();

    expect(customRegTx.outputs[0].value).toBe(41040n);
    expect(customRegTx.outputs[0].additionalRegisters).toEqual({ R4: "0e00" });
    expect(customRegTx.burning).toEqual({ nanoErgs: 0n, tokens: [] });

    const underfundedInput = mockUTxO({
      value: 40320n + RECOMMENDED_MIN_FEE_VALUE,
      ergoTree: a1.ergoTree
    });

    expect(() =>
      new TransactionBuilder(height).from(underfundedInput).to(mintOutput).payMinFee().build()
    ).toThrow(InsufficientInputs);
  });

  it("Should preserve minting input during change re-selection with CherryPick and orderBy", () => {
    const tokenId = "1fd6e032e8476c4aa54c18c1a308dce83940e8f4a28f576440513ed7326ad489";
    const mintInput = mockUTxO({
      value: SAFE_MIN_BOX_VALUE,
      ergoTree: a1.ergoTree,
      assets: [{ tokenId, amount: 10n }]
    });
    const ergInput = mockUTxO({
      value: SAFE_MIN_BOX_VALUE * 2n,
      ergoTree: a1.ergoTree
    });

    const cherryPickTx = new TransactionBuilder(height)
      .from([mintInput, ergInput])
      .to(
        new OutputBuilder(SAFE_MIN_BOX_VALUE, a2.address).mintToken({
          tokenId: mintInput.boxId,
          amount: 100n,
          name: "TestToken"
        })
      )
      .configureSelector((selector) => selector.defineStrategy(new CherryPickSelectionStrategy()))
      .sendChangeTo(a1.address)
      .build();

    expect(cherryPickTx.inputs).toHaveLength(2);
    expect(cherryPickTx.inputs[0].boxId).toBe(mintInput.boxId);
    expect(cherryPickTx.outputs[0].assets).toEqual([{ tokenId: mintInput.boxId, amount: 100n }]);
    expect(cherryPickTx.burning).toEqual({ nanoErgs: 0n, tokens: [] });

    const orderedTx = new TransactionBuilder(height)
      .from([mintInput, ergInput])
      .to(
        new OutputBuilder(SAFE_MIN_BOX_VALUE, a2.address).mintToken({
          tokenId: mintInput.boxId,
          amount: 100n,
          name: "TestToken"
        })
      )
      .configureSelector((selector) => selector.orderBy((box) => box.value, "desc"))
      .sendChangeTo(a1.address)
      .build();

    expect(orderedTx.inputs).toHaveLength(2);
    expect(orderedTx.inputs[0].boxId).toBe(mintInput.boxId);
    expect(orderedTx.outputs[0].assets).toEqual([{ tokenId: mintInput.boxId, amount: 100n }]);
    expect(orderedTx.burning).toEqual({ nanoErgs: 0n, tokens: [] });
  });
});

/**
 * From bk#4411 in Discord:
 *
 * Here's a little feedback: I'm doing something not supported by EIP-004 when I create a
 * new token by creating a normal "mint token" style box with 1 new token, but I am also
 * putting 1 of the same token in a separate box in the same tx.  You can see an example here:
 * https://testnet.ergoplatform.com/en/transactions/9a8489d6d894e420a0b6a0e9f4e2c26ff65b44539789a2c275ef08df39d2e5be
 *
 * It's not supported in the EIP-004 sense because the "emission amount" ends up wrong (see
 * https://testnet.ergoplatform.com/en/token/9c41d475fec39024194982e64f9c34c27c8bc11900ba85d985ccef1f5ec8d95f
 * that it is 1 instead of 2). My fleet issue is that my tx seems to fail validation in
 * BoxSelector._getUnreachedTargets. I have hacked around this by adding a
 * .burnTokens({amount: '-2', tokenId: newUserTokenId,}) to my tx builder which works but
 * feels like an abuse of the API.
 */
describe("Non-standardized token minting", () => {
  const input = first(regularBoxes);
  const mintingTokenId = input.boxId;

  it("Should 'manually' mint tokens, this must bypass EIP-4 validations", () => {
    const transaction = new TransactionBuilder(height)
      .from(input)
      .to(
        new OutputBuilder(SAFE_MIN_BOX_VALUE, a1.address)
          .addTokens({
            tokenId: mintingTokenId,
            amount: 1n
          })
          .setAdditionalRegisters({
            R4: SColl(SByte, utf8.decode("TestToken")).toHex(), //         name
            R5: SColl(SByte, utf8.decode("Description test")).toHex(), //  description
            R6: SColl(SByte, utf8.decode("4")).toHex() //                  decimals
          })
      )
      .and.to(
        new OutputBuilder(SAFE_MIN_BOX_VALUE, a2.address).addTokens({
          tokenId: mintingTokenId,
          amount: 1n
        })
      )
      .sendChangeTo(a1.address)
      .payMinFee()
      .build();

    expect(transaction.outputs).toHaveLength(4); // output 1, 2, change and fee
    expect(
      transaction.outputs.filter((x) => x.assets.some((x) => x.tokenId === input.boxId))
    ).toHaveLength(2);

    const mintingBox = transaction.outputs[0];
    expect(mintingBox.assets).toEqual([{ tokenId: mintingTokenId, amount: 1n }]);
    expect(mintingBox.additionalRegisters).toEqual({
      R4: "0e0954657374546f6b656e",
      R5: "0e104465736372697074696f6e2074657374",
      R6: "0e0134"
    });

    const sendingBox = transaction.outputs[1];
    expect(sendingBox.assets).toEqual([{ tokenId: mintingTokenId, amount: 1n }]);
    expect(sendingBox.additionalRegisters).toEqual({});
  });

  it("Should fail if trying to mint in a non-standardized way", () => {
    expect(() => {
      new TransactionBuilder(height)
        .from(input)
        .to(
          new OutputBuilder(SAFE_MIN_BOX_VALUE, a1.address).mintToken({
            tokenId: mintingTokenId,
            amount: 1n,
            name: "TestToken",
            decimals: 4,
            description: "Description test"
          })
        )
        .and.to(
          new OutputBuilder(SAFE_MIN_BOX_VALUE, a2.address).addTokens({
            tokenId: mintingTokenId,
            amount: 1n
          })
        )
        .sendChangeTo(a1.address)
        .payMinFee()
        .build();
    }).toThrow(NonStandardizedMinting);
  });

  it("Should fail if trying to mint in a non-standardized way when tokenId is omitted", () => {
    expect(() => {
      new TransactionBuilder(height)
        .from(input)
        .to(
          new OutputBuilder(SAFE_MIN_BOX_VALUE, a1.address).mintToken({
            amount: 1n,
            name: "TestToken",
            decimals: 4,
            description: "Description test"
          })
        )
        .and.to(
          new OutputBuilder(SAFE_MIN_BOX_VALUE, a2.address).addTokens({
            tokenId: mintingTokenId,
            amount: 1n
          })
        )
        .sendChangeTo(a1.address)
        .payMinFee()
        .build();
    }).toThrow(NonStandardizedMinting);
  });

  it("Should allow minting alongside unrelated outputs", () => {
    const transaction = new TransactionBuilder(height)
      .from(input)
      .to(
        new OutputBuilder(SAFE_MIN_BOX_VALUE, a1.address).mintToken({
          amount: 1n,
          name: "TestToken",
          decimals: 4,
          description: "Description test"
        })
      )
      .and.to(new OutputBuilder(SAFE_MIN_BOX_VALUE, a2.address))
      .sendChangeTo(a1.address)
      .payMinFee()
      .build();

    expect(transaction.outputs).toHaveLength(4);
    expect(transaction.outputs[0].assets).toEqual([{ tokenId: mintingTokenId, amount: 1n }]);
    expect(transaction.outputs[1].assets).toEqual([]);
  });
});

describe("Token burning", () => {
  it("Should explicitly burn tokens", () => {
    const nftTokenId = "bf2afb01fde7e373e22f24032434a7b883913bd87a23b62ee8b43eba53c9f6c2";
    const regularTokenId = "007fd64d1ee54d78dd269c8930a38286caa28d3f29d27cadcb796418ab15c283";

    const transaction = new TransactionBuilder(height)
      .from(regularBoxes)
      .burnTokens([
        { tokenId: nftTokenId, amount: 1n },
        { tokenId: regularTokenId, amount: 126679716n }
      ])
      .sendChangeTo(a1.address)
      .build();

    const allOutputTokens = transaction.outputs.flatMap((x) => x.assets);
    expect(allOutputTokens.find((x) => x.tokenId === nftTokenId)).toBeFalsy();
    expect(transaction.burning.tokens).not.toHaveLength(0);
  });

  it("Should burn tokens by omitting change address and explicitly allowing token burning", () => {
    const inputs = regularBoxes.filter(
      (input) => input.boxId === "2555e34138d276905fe0bc19240bbeca10f388a71f7b4d2f65a7d0bfd23c846d"
    );

    // tokens can alternatively be burned by omitting the change address
    const transaction = new TransactionBuilder(height)
      .from(inputs)
      .to(
        new OutputBuilder(1000000000n - RECOMMENDED_MIN_FEE_VALUE, a1.address).addTokens({
          tokenId: "0cd8c9f416e5b1ca9f986a7f10a84191dfb85941619e49e53c0dc30ebf83324b",
          amount: 5n
        })
      )
      .payFee(RECOMMENDED_MIN_FEE_VALUE)
      .configure((settings) => settings.allowTokenBurning(true)) // explicitly allow token burning
      .build();

    expect(transaction.outputs).toHaveLength(2);
    expect(transaction.burning.tokens).not.toHaveLength(0);
    const output = transaction.outputs[0];

    expect(output.assets).toEqual([
      {
        tokenId: "0cd8c9f416e5b1ca9f986a7f10a84191dfb85941619e49e53c0dc30ebf83324b",
        amount: 5n
      }
    ]);
  });

  it("Should fail if burning is not explicit allowed", () => {
    const outputValue = sumBy(regularBoxes, (x) => x.value) - RECOMMENDED_MIN_FEE_VALUE;

    // tokens can alternatively be burned by omitting the change address
    const builder = new TransactionBuilder(height)
      .from(regularBoxes)
      .to(new OutputBuilder(outputValue, a1.address)) // force add boxes to be included by adding all nanoergs
      .payFee(RECOMMENDED_MIN_FEE_VALUE);

    expect(() => {
      builder.build();
    }).toThrow(NotAllowedTokenBurning);
  });

  it("Should report a negative output token total instead of token burning", () => {
    const tokenId = "0cd8c9f416e5b1ca9f986a7f10a84191dfb85941619e49e53c0dc30ebf83324b";

    for (const value of [SAFE_MIN_BOX_VALUE, estimateMinBoxValue()]) {
      const builder = new TransactionBuilder(height)
        .from(regularBoxes)
        .to(
          new OutputBuilder(value, a1.address)
            .addTokens({ tokenId, amount: 10n })
            .addTokens({ tokenId, amount: -15n })
        )
        .payFee(RECOMMENDED_MIN_FEE_VALUE)
        .sendChangeTo(a2.address);

      expect(() => builder.build()).toThrow(InsufficientTokenAmount);
    }
  });

  it("Should fail if trying to burn ERG", () => {
    const outputValue = 1000000000n - RECOMMENDED_MIN_FEE_VALUE;
    const builder = new TransactionBuilder(height)
      .from(
        regularBoxes.filter(
          (input) =>
            input.boxId === "2555e34138d276905fe0bc19240bbeca10f388a71f7b4d2f65a7d0bfd23c846d"
        )
      )
      .to(new OutputBuilder(outputValue - 1000000n, a1.address)) // will try to burn 1000000n
      .payFee(RECOMMENDED_MIN_FEE_VALUE);

    expect(() => {
      builder.build();
    }).toThrow(MalformedTransaction);
  });

  it("Should fail if trying to burn ERG even if burning is explicitly allowed", () => {
    const outputValue = 1000000000n - RECOMMENDED_MIN_FEE_VALUE;
    const inputs = regularBoxes.filter(
      (input) => input.boxId === "2555e34138d276905fe0bc19240bbeca10f388a71f7b4d2f65a7d0bfd23c846d"
    );

    const builder = new TransactionBuilder(height)
      .from(inputs)
      .to(new OutputBuilder(outputValue - 1000000n, a1.address)) // will try to burn 1000000n
      .payFee(RECOMMENDED_MIN_FEE_VALUE)
      .configure((settings) => settings.allowTokenBurning(true));

    expect(() => {
      builder.build();
    }).toThrow(MalformedTransaction);
  });

  it("Should reject zero or negative token burning amounts", () => {
    const tokenIdA = "bf2afb01fde7e373e22f24032434a7b883913bd87a23b62ee8b43eba53c9f6c2";
    const tokenIdB = "007fd64d1ee54d78dd269c8930a38286caa28d3f29d27cadcb796418ab15c283";

    const builder = new TransactionBuilder(height).from(regularBoxes);

    expect(() => {
      builder.burnTokens({ tokenId: tokenIdA, amount: 0n });
    }).toThrow(RangeError);

    expect(() => {
      builder.burnTokens({ tokenId: tokenIdA, amount: -10n });
    }).toThrow(RangeError);

    expect(() => {
      builder.burnTokens([
        { tokenId: tokenIdA, amount: 1n },
        { tokenId: tokenIdB, amount: "-5" }
      ]);
    }).toThrow(RangeError);

    expect(builder.burning).toBeUndefined();

    builder
      .burnTokens({ tokenId: tokenIdA, amount: 1n })
      .burnTokens({ tokenId: tokenIdB, amount: 10n });

    expect(builder.burning).toHaveLength(2);
  });
});

describe("Plugins", () => {
  it("Should include inputs, data inputs and outputs from plugin", () => {
    const tx = new TransactionBuilder(height)
      .extend(({ addInputs, addDataInputs, addOutputs }) => {
        addInputs(regularBoxes);
        addDataInputs(first(regularBoxes));
        addOutputs(new OutputBuilder(SAFE_MIN_BOX_VALUE, a1.address, height));
      })
      .sendChangeTo("9hY16vzHmmfyVBwKeFGHvb2bMFsG94A1u7To1QWtUokACyFVENQ")
      .build();

    expect(tx.outputs).toHaveLength(2); // output from plugin context and change
    expect(tx.outputs[0].ergoTree).toBe(a1.ergoTree);
    expect(tx.inputs).toHaveLength(regularBoxes.length); // should include all inputs added from plugin context
    expect(tx.dataInputs).toHaveLength(1);
    expect(tx.dataInputs[0].boxId).toBe(regularBoxes[0].boxId);
  });

  it("Should include inputs, data inputs and outputs from multiple plugins", () => {
    const tx = new TransactionBuilder(height)
      .extend(({ addInputs, addDataInputs, addOutputs }) => {
        addInputs(regularBoxes[1]);
        addDataInputs(regularBoxes[1]);
        addOutputs(new OutputBuilder(SAFE_MIN_BOX_VALUE, a1.address, height));
      })
      .extend(({ addInputs, addDataInputs, addOutputs }) => {
        addInputs(regularBoxes[2]);
        addDataInputs(regularBoxes[2]);
        addOutputs(new OutputBuilder(SAFE_MIN_BOX_VALUE, a2.address, height));
      })
      .sendChangeTo("9hY16vzHmmfyVBwKeFGHvb2bMFsG94A1u7To1QWtUokACyFVENQ")
      .build();

    expect(tx.outputs).toHaveLength(3); // two output from plugin context and one from change
    expect(tx.outputs[0].ergoTree).toBe(a1.ergoTree);
    expect(tx.outputs[1].ergoTree).toBe(a2.ergoTree);

    expect(tx.inputs).toHaveLength(2); // should include all inputs added from plugin context

    expect(tx.dataInputs).toHaveLength(2);
    expect(tx.dataInputs[0].boxId).toBe(regularBoxes[1].boxId);
    expect(tx.dataInputs[1].boxId).toBe(regularBoxes[2].boxId);
  });

  it("Should burn tokens, plugin context allowed", () => {
    const tokenIda = "bf2afb01fde7e373e22f24032434a7b883913bd87a23b62ee8b43eba53c9f6c2";
    const tokenIdb = "007fd64d1ee54d78dd269c8930a38286caa28d3f29d27cadcb796418ab15c283";

    const tx = new TransactionBuilder(height)
      .from(regularBoxes)
      .configure((settings) => settings.allowTokenBurningFromPlugins(true))
      .extend(({ burnTokens }) => {
        burnTokens([
          { tokenId: tokenIda, amount: 1n },
          { tokenId: tokenIdb, amount: 126n }
        ]);
      })
      .sendChangeTo("9hY16vzHmmfyVBwKeFGHvb2bMFsG94A1u7To1QWtUokACyFVENQ")
      .build()
      .toPlainObject("EIP-12");

    expect(utxoSum(tx.outputs, tokenIda) - utxoSum(tx.inputs, tokenIda)).toBe(-1n);
    expect(utxoSum(tx.outputs, tokenIdb) - utxoSum(tx.inputs, tokenIdb)).toBe(-126n);
  });

  it("Should burn tokens, global context allowed", () => {
    const tokenIda = "bf2afb01fde7e373e22f24032434a7b883913bd87a23b62ee8b43eba53c9f6c2";
    const tokenIdb = "007fd64d1ee54d78dd269c8930a38286caa28d3f29d27cadcb796418ab15c283";

    const tx = new TransactionBuilder(height)
      .from(regularBoxes)
      .configure((settings) => settings.allowTokenBurning(true))
      .extend(({ burnTokens }) => {
        burnTokens([
          { tokenId: tokenIda, amount: 1n },
          { tokenId: tokenIdb, amount: 126n }
        ]);
      })
      .sendChangeTo("9hY16vzHmmfyVBwKeFGHvb2bMFsG94A1u7To1QWtUokACyFVENQ")
      .build()
      .toEIP12Object();

    expect(utxoSum(tx.outputs, tokenIda) - utxoSum(tx.inputs, tokenIda)).toBe(-1n);
    expect(utxoSum(tx.outputs, tokenIdb) - utxoSum(tx.inputs, tokenIdb)).toBe(-126n);
  });

  it("Should fail if burning is not allowed", () => {
    const tokenIda = "bf2afb01fde7e373e22f24032434a7b883913bd87a23b62ee8b43eba53c9f6c2";
    const tokenIdb = "007fd64d1ee54d78dd269c8930a38286caa28d3f29d27cadcb796418ab15c283";

    expect(() => {
      new TransactionBuilder(height)
        .from(regularBoxes)
        .extend(({ burnTokens }) => {
          burnTokens([
            { tokenId: tokenIda, amount: 1n },
            { tokenId: tokenIdb, amount: 126n }
          ]);
        })
        .build();
    }).toThrow(NotAllowedTokenBurning);
  });

  it("Should not execute plugins more tha one time", () => {
    const plugin = vi.fn(({ addOutputs }) => {
      addOutputs(new OutputBuilder(SAFE_MIN_BOX_VALUE, a1.address));
    });

    const tx = new TransactionBuilder(height)
      .from(regularBoxes)
      .extend(plugin)
      .sendChangeTo(a2.address);

    const builtTx = tx.build();

    expect(tx.outputs).toHaveLength(1);
    expect(builtTx.outputs).toHaveLength(2); // output from plugin and change

    expect(tx.outputs.at(0).ergoTree).toBe(a1.ergoTree);
    expect(plugin).toBeCalledTimes(1);

    for (let i = 0; i < 5; i++) {
      tx.build();
    }

    expect(plugin).toBeCalledTimes(1); // should not do subsequent calls
  });
});

describe("Lazy context extension resolution", () => {
  const newInput = (value = 10n * SAFE_MIN_BOX_VALUE) =>
    new ErgoUnsignedInput(mockUTxO({ value, ergoTree: regularBoxes[0].ergoTree }));

  const newInputPointingTo = (output: OutputBuilder) =>
    newInput().setContextExtension({ 0: (ctx) => SInt(ctx.outputIndex(output)) });

  /** Creates outputs with distinct values, so they can be identified in the built transaction */
  const newOutput = (offset = 0) =>
    new OutputBuilder(SAFE_MIN_BOX_VALUE + BigInt(offset), a1.address);

  const newBuilder = (...inputs: ErgoUnsignedInput[]) =>
    new TransactionBuilder(height)
      .from(inputs, { ensureInclusion: true })
      .payFee(RECOMMENDED_MIN_FEE_VALUE)
      .sendChangeTo(a2.address);

  /** Reads the output pointed by a context variable of a built transaction */
  function pointedOutput(tx: ErgoUnsignedTransaction, inputIndex = 0, key = 0) {
    const index = decode<number>(tx.inputs[inputIndex].extension[key])?.data;
    return tx.outputs[index as number];
  }

  it("Should resolve the index of a single output", () => {
    const output = newOutput();
    const input = newInput().setContextExtension({
      0: SBool(true),
      1: (ctx) => SInt(ctx.outputIndex(output)),
      2: "0402"
    });

    const tx = newBuilder(input).to(output).build();

    const extension = { 0: "0101", 1: SInt(0).toHex(), 2: "0402" };
    expect(tx.inputs[0].extension).toEqual(extension);
    expect(tx.toEIP12Object().inputs[0].extension).toEqual(extension);
    expect(tx.toPlainObject().inputs[0].extension).toEqual(extension);
  });

  it("Should resolve the indexes of several outputs", () => {
    const outputs = [newOutput(0), newOutput(1), newOutput(2)];
    const input = newInput().setContextExtension({
      0: (ctx) => SInt(ctx.outputIndex(outputs[2])),
      1: (ctx) => SInt(ctx.outputIndex(outputs[0])),
      2: (ctx) => SInt(ctx.outputIndex(outputs[1])).toHex() // hex is also accepted
    });

    const tx = newBuilder(input).to(outputs).build();

    expect(tx.inputs[0].extension).toEqual({
      0: SInt(2).toHex(),
      1: SInt(0).toHex(),
      2: SInt(1).toHex()
    });
  });

  it("Should follow outputs inserted before the target", () => {
    const output = newOutput(1);
    const input = newInputPointingTo(output);

    const tx = newBuilder(input)
      .to(output)
      .to([newOutput(2), newOutput(3)], { index: 0 })
      .build();

    expect(tx.inputs[0].extension).toEqual({ 0: SInt(2).toHex() });
    expect(pointedOutput(tx).value).toBe(output.value);
  });

  it("Should resolve to the first position if the same output is added twice", () => {
    const output = newOutput(1);
    const input = newInputPointingTo(output);

    const tx = newBuilder(input).to([newOutput(), output, output]).build();

    expect(tx.inputs[0].extension).toEqual({ 0: SInt(1).toHex() });
  });

  it("Should work with multiple plugins", () => {
    const plugin =
      (input: ErgoUnsignedInput, output: OutputBuilder): FleetPlugin =>
      ({ addInputs, addOutputs }) => {
        addOutputs(output, { index: 0 }); // moves outputs from previous plugins
        addInputs(
          input.setContextExtension({ 0: SBool(true), 1: (ctx) => SInt(ctx.outputIndex(output)) })
        );
      };

    const [outputA, outputB] = [newOutput(1), newOutput(2)];
    const tx = newBuilder()
      .to(newOutput())
      .extend(plugin(newInput(), outputA))
      .extend(plugin(newInput(), outputB))
      .build();

    expect(tx.inputs.map((input) => input.extension)).toEqual([
      { 0: "0101", 1: SInt(1).toHex() },
      { 0: "0101", 1: SInt(0).toHex() }
    ]);
    expect(pointedOutput(tx, 0, 1).value).toBe(outputA.value);
    expect(pointedOutput(tx, 1, 1).value).toBe(outputB.value);
  });

  it("Should work with fee and change outputs", () => {
    const output = newOutput(1);
    const input = newInputPointingTo(output);

    const tx = newBuilder(input).to([newOutput(), output]).build();

    expect(tx.outputs).toHaveLength(4);
    expect(tx.outputs[2].ergoTree).toBe(FEE_CONTRACT);
    expect(tx.outputs[3].change).toBe(true);
    expect(pointedOutput(tx).value).toBe(output.value);
  });

  it("Should throw if the output is not in the transaction", () => {
    const missing = newOutput();
    const input = newInputPointingTo(missing);
    const builder = newBuilder(input).to(newOutput());

    expect(() => builder.build()).toThrow(NotFoundError);
    expect(() => builder.build()).toThrow("output is not present in the transaction");

    // a clone is a different output
    expect(() => builder.to(missing.clone()).build()).toThrow(NotFoundError);
    expect(() => builder.to(missing).build()).not.toThrow();
  });

  it("Should resolve again on each build", () => {
    const output = newOutput(1);
    const input = newInputPointingTo(output);
    const builder = newBuilder(input).to(output);

    const first = builder.build();
    const second = builder.to(newOutput(2), { index: 0 }).build();

    expect(first.inputs[0].extension).toEqual({ 0: SInt(0).toHex() });
    expect(second.inputs[0].extension).toEqual({ 0: SInt(1).toHex() });
    expect(pointedOutput(first).value).toBe(output.value);
    expect(pointedOutput(second).value).toBe(output.value);

    // the input of the caller remains unresolved
    expect(builder.inputs.at(0)).toBe(input);
    expect(() => input.extension).toThrow(UnresolvedContextExtension);
  });

  it("Should only resolve inputs that are part of the transaction", () => {
    const callback = vi.fn(() => SInt(0));
    const tx = newBuilder(newInput())
      .from(newInput().setContextExtension({ 0: callback }))
      .to(newOutput())
      .build();

    expect(tx.inputs).toHaveLength(1);
    expect(callback).not.toBeCalled();
  });

  it("Should resolve data inputs", () => {
    const output = newOutput();
    const dataInput = newInputPointingTo(output);

    const tx = newBuilder(newInput()).withDataFrom(dataInput).to(output).build();

    expect(tx.dataInputs[0].extension).toEqual({ 0: SInt(0).toHex() });
  });

  it("Should resolve inputs created by another copy of the package", () => {
    const output = new otherCore.OutputBuilder(SAFE_MIN_BOX_VALUE, a1.address);
    const input = new otherCore.ErgoUnsignedInput(
      mockUTxO({ value: 10n * SAFE_MIN_BOX_VALUE, ergoTree: a1.ergoTree })
    ).setContextExtension({ 0: "0402", 1: (ctx) => SInt(ctx.outputIndex(output)) });

    const tx = new TransactionBuilder(height)
      .extend(({ addInputs, addOutputs }) => {
        // the classes are nominally different, as they have private members
        addOutputs(output as unknown as OutputBuilder);
        addOutputs(newOutput(), { index: 0 });
        addInputs(input);
      })
      .sendChangeTo(a2.address)
      .build();

    expect(tx.inputs[0]).toBeInstanceOf(ErgoUnsignedInput);
    expect(tx.inputs[0].extension).toEqual({ 0: "0402", 1: SInt(1).toHex() });
  });

  it("Should throw if a callback doesn't return a value", () => {
    const input = newInput();
    const builder = newBuilder(input).to(newOutput());

    for (const value of [undefined, ""]) {
      input.setContextExtension({ 0: "0402", 7: () => value as string });
      expect(() => builder.build()).toThrow(
        `The context extension callback at '7' of the input '${input.boxId}' did not return a value.`
      );
    }
  });

  it("Should let a contract find the output by its index", () => {
    const contract = compile(
      `{
        val index = getVar[Int](0).get
        val out = OUTPUTS(index)

        sigmaProp(index == 1 && out.propositionBytes == SELF.propositionBytes && out.value == SELF.value)
      }`
    );

    const chain = new MockChain({ height });
    const bob = chain.newParty("bob").addBalance({ nanoergs: 10n * SAFE_MIN_BOX_VALUE });
    const vault = chain.addParty(contract.toHex(), "vault");
    vault.addBalance({ nanoergs: 2n * SAFE_MIN_BOX_VALUE });

    const input = new ErgoUnsignedInput(vault.utxos.at(0));
    const recreated = new OutputBuilder(input.value, contract.toHex());
    const builder = new TransactionBuilder(height)
      .from(bob.utxos)
      .extend(({ addInputs, addOutputs }) => {
        addOutputs(recreated);
        addInputs(input.setContextExtension({ 0: (ctx) => SInt(ctx.outputIndex(recreated)) }));
      })
      .payFee(RECOMMENDED_MIN_FEE_VALUE)
      .sendChangeTo(bob.address.encode());

    // the contract requires the output to be at index 1
    const rejected = builder.build().toEIP12Object();
    expect(chain.execute(rejected, { signers: [bob], throw: false })).toBe(false);

    const accepted = builder.to(newOutput(), { index: 0 }).build().toEIP12Object();
    expect(chain.execute(accepted, { signers: [bob] })).toBe(true);
    expect(vault.balance.nanoergs).toBe(input.value);
  });
});
