import { FleetError } from "@fleet-sdk/common";

export class MalformedTransaction extends FleetError {
  constructor(message: string) {
    super(`Malformed transaction: ${message}`);
  }
}
