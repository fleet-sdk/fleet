import { isEmpty } from "@fleet-sdk/common";
import { utf8 } from "@fleet-sdk/crypto";
import { SByte, SColl } from "@fleet-sdk/serializer";
import type { OutputBuilder } from "./outputBuilder";

/**
 * Fills R4-R6 with the EIP-4 token metadata, if the output is minting a token and
 * has no registers set.
 */
export function setDefaultMintingRegisters(output: OutputBuilder): void {
  const minting = output.minting;
  if (!minting || !isEmpty(output.additionalRegisters)) return;

  output.setAdditionalRegisters({
    R4: SColl(SByte, utf8.decode(minting.name || "")),
    R5: SColl(SByte, utf8.decode(minting.description || "")),
    R6: SColl(SByte, utf8.decode(minting.decimals?.toString() || "0"))
  });
}
