import { FleetError } from "@fleet-sdk/common";

export class InvalidInput extends FleetError {
  constructor(boxId: string) {
    super(`Invalid input: ${boxId}`);
  }
}
