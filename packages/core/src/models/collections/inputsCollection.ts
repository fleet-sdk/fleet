import {
  type Amount,
  type Box,
  type BoxId,
  Collection,
  type CollectionAddOptions,
  type OneOrMore,
  isDefined
} from "@fleet-sdk/common";
import { DuplicateInputError, NotFoundError } from "../../errors";
import { ErgoUnsignedInput } from "../ergoUnsignedInput";

export class InputsCollection extends Collection<ErgoUnsignedInput, Box<Amount>> {
  constructor();
  constructor(box: Box<Amount>);
  constructor(boxes: Box<Amount>[]);
  constructor(boxes?: OneOrMore<Box<Amount>>) {
    super();
    if (isDefined(boxes)) this.add(boxes);
  }

  protected override _map(input: Box<Amount> | ErgoUnsignedInput): ErgoUnsignedInput {
    return isUnsignedInput(input) ? input : new ErgoUnsignedInput(input);
  }

  protected override _addOne(box: Box<Amount>, options?: CollectionAddOptions): number {
    if (this._items.some((item) => item.boxId === box.boxId)) {
      throw new DuplicateInputError(box.boxId);
    }

    return super._addOne(box, options);
  }

  public remove(boxId: BoxId): number;
  public remove(index: number): number;
  public remove(boxIdOrIndex: BoxId | number): number {
    let index = -1;
    if (typeof boxIdOrIndex === "number") {
      if (this._isIndexOutOfBounds(boxIdOrIndex)) {
        throw new RangeError(`Index '${boxIdOrIndex}' is out of range.`);
      }

      index = boxIdOrIndex;
    } else {
      index = this._items.findIndex((box) => box.boxId === boxIdOrIndex);

      if (this._isIndexOutOfBounds(index)) {
        throw new NotFoundError(
          "The input you are trying to remove is not present in the inputs collection."
        );
      }
    }

    this._items.splice(index, 1);
    return this.length;
  }
}

/**
 * Checks the shape instead of using `instanceof`, which fails for inputs created by another
 * loaded copy of this package. Copying those would throw if they have unresolved callbacks.
 */
function isUnsignedInput(input: Box<Amount> | ErgoUnsignedInput): input is ErgoUnsignedInput {
  return "resolveContextExtension" in input;
}
