import { FleetError } from "@fleet-sdk/common";

export class InvalidAddress extends FleetError {
  constructor(address: string) {
    super(`Invalid Ergo address: ${address}`);
  }
}
