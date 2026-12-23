import { FleetError } from "@fleet-sdk/common";

export class UndefinedCreationHeight extends FleetError {
  constructor() {
    super("Creation Height is undefined.");
  }
}
