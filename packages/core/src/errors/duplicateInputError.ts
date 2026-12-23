import { FleetError } from "@fleet-sdk/common";

export class DuplicateInputError extends FleetError {
  constructor(boxId: string) {
    super(`Box '${boxId}' is already included.`);
  }
}
