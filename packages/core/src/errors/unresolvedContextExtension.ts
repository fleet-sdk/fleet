import { FleetError } from "@fleet-sdk/common";

export class UnresolvedContextExtension extends FleetError {
  constructor(boxId: string, keys: string[]) {
    super(
      `The context extension of the input '${boxId}' has unresolved callbacks at: ${keys.join(", ")}. They are only resolved in the inputs of the transaction returned by 'TransactionBuilder.build()'.`
    );
  }
}
