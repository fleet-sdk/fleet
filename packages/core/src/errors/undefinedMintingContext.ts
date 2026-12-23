import { FleetError } from "@fleet-sdk/common";

export class UndefinedMintingContext extends FleetError {
  constructor() {
    super(
      "Minting context is undefined. Transaction's inputs must be included in order to determine minting token id."
    );
  }
}
