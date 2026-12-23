import { ensureBigInt } from "@fleet-sdk/common";
import {
  type Amount,
  type Box,
  ErgoUnsignedInput,
  type FleetPlugin,
  OutputBuilder,
  SAFE_MIN_BOX_VALUE,
  type TokenAmount
} from "@fleet-sdk/core";
import { SByte, SColl, SInt } from "@fleet-sdk/serializer";
import { getTokenPrice, isBabelContractForTokenId, isValidBabelBox } from "./utils";

export function BabelSwapPlugin(babelBox: Box<Amount>, token: TokenAmount<Amount>): FleetPlugin {
  if (!isValidBabelBox(babelBox)) throw new Error("Invalid Babel Box.");

  if (!isBabelContractForTokenId(babelBox.ergoTree, token.tokenId)) {
    throw new Error(
      `The Babel Box '${babelBox.boxId}' is not compatible with Token ID '${token.tokenId}'.`
    );
  }

  const changeAmount =
    ensureBigInt(babelBox.value) - ensureBigInt(token.amount) * getTokenPrice(babelBox);

  if (changeAmount < SAFE_MIN_BOX_VALUE) {
    throw new Error(
      "The selected Babel Box does not have enough ERG to perform a swap for the selected amount of tokens."
    );
  }

  return ({ addInputs, addOutputs }) => {
    // created on each run, so builders sharing this plugin don't share the context extension
    const input = new ErgoUnsignedInput(babelBox);
    const output = OutputBuilder.from(input)
      .setValue(changeAmount)
      .addTokens(token)
      .setAdditionalRegisters({ R6: SColl(SByte, input.boxId) });

    addOutputs(output);
    addInputs(input.setContextExtension({ 0: (ctx) => SInt(ctx.outputIndex(output)) }));
  };
}
