import { FleetError } from "@fleet-sdk/common";

/**
 * Thrown when an output holds less than the minimum value required for its size.
 */
export class InsufficientBoxValue extends FleetError {
  readonly index: number;
  readonly value: bigint;
  readonly minValue: bigint;

  constructor(index: number, value: bigint, minValue: bigint) {
    super(
      `Insufficient box value: output #${index} holds ${value} nanoERG, but its size requires at least ${minValue} nanoERG.`
    );

    this.index = index;
    this.value = value;
    this.minValue = minValue;
  }
}
