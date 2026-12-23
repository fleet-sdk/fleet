import { FleetError } from "@fleet-sdk/common";

export class DuplicateInputSelectionError extends FleetError {
  constructor() {
    super("One or more inputs was selected more than one time by the current selection strategy.");
  }
}
