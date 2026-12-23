import type {
  Amount,
  Box,
  ContextExtension,
  DataInput,
  EIP12UnsignedDataInput,
  EIP12UnsignedInput,
  HexString,
  NonMandatoryRegisters,
  PlainObjectType,
  UnsignedInput
} from "@fleet-sdk/common";
import { FleetError } from "@fleet-sdk/common";
import type { ConstantInput, OutputBuilder } from "../builder";
import { UnresolvedContextExtension } from "../errors";
import { ErgoBox } from "./ergoBox";

type InputBox<R extends NonMandatoryRegisters> = Box<Amount, R> & {
  extension?: ContextExtension;
};

/** Information about the transaction being built, available to {@link ContextVarCallback}. */
export type ContextVarResolutionContext = {
  /**
   * Get the final index of an output in the transaction
   * @param output the same instance added to the transaction, not a clone of it
   * @throws NotFoundError if the output is not present in the transaction
   */
  outputIndex: (output: OutputBuilder) => number;
};

/** Computes the value of a context variable during `TransactionBuilder.build()`. */
export type ContextVarCallback = (context: ContextVarResolutionContext) => ConstantInput;

type ContextExtensionInput = ContextExtension<ConstantInput | ContextVarCallback>;

export class ErgoUnsignedInput<
  R extends NonMandatoryRegisters = NonMandatoryRegisters
> extends ErgoBox<R> {
  readonly #extension: ContextExtension<HexString | ContextVarCallback> = {};

  /**
   * Context extension, with values as hex
   * @throws UnresolvedContextExtension if there are callbacks waiting to be resolved
   */
  get extension(): ContextExtension {
    const unresolved = Object.entries(this.#extension).filter(([, c]) => typeof c === "function");
    if (unresolved.length > 0) {
      throw new UnresolvedContextExtension(
        this.boxId,
        unresolved.map(([key]) => key)
      );
    }

    return this.#extension as ContextExtension;
  }

  constructor(box: InputBox<R>) {
    super(box);
    if (box.extension) this.setContextExtension(box.extension);
  }

  /**
   * Merge variables into the context extension
   * @param extension constants, hex strings, or callbacks. Callbacks are resolved during
   * `TransactionBuilder.build()`, once the order of the outputs is final.
   */
  setContextExtension(extension: ContextExtensionInput): ErgoUnsignedInput {
    for (const key in extension) {
      const c = extension[key];
      if (!c) continue;

      this.#extension[key] = typeof c === "object" ? c.toHex() : c;
    }

    return this;
  }

  /**
   * Resolve the callbacks of the context extension
   * @returns a resolved copy, the input itself is not changed
   * @throws FleetError if a callback doesn't return a value
   */
  resolveContextExtension(context: ContextVarResolutionContext): ErgoUnsignedInput {
    const resolved = new ErgoUnsignedInput(new ErgoBox(this));
    for (const key in this.#extension) {
      const c = this.#extension[key];
      const value = typeof c === "function" ? c(context) : c;
      if (!value) {
        throw new FleetError(
          `The context extension callback at '${key}' of the input '${this.boxId}' did not return a value.`
        );
      }

      resolved.setContextExtension({ [key]: value });
    }

    return resolved;
  }

  /**
   * @deprecated use `setContextExtension` instead. It will be removed in v1.0.0.
   */
  setContextVars(extension: ContextExtensionInput): ErgoUnsignedInput {
    return this.setContextExtension(extension);
  }

  override toPlainObject(type: "EIP-12"): EIP12UnsignedInput;
  override toPlainObject(type: "minimal"): UnsignedInput;
  override toPlainObject(type: PlainObjectType): EIP12UnsignedInput | UnsignedInput;
  override toPlainObject(type: PlainObjectType): EIP12UnsignedInput | UnsignedInput {
    return { ...super.toPlainObject(type), extension: { ...this.extension } };
  }

  toDataInputPlainObject(type: "EIP-12"): EIP12UnsignedDataInput;
  toDataInputPlainObject(type: "minimal"): DataInput;
  toDataInputPlainObject(type: PlainObjectType): EIP12UnsignedDataInput | DataInput;
  toDataInputPlainObject(type: PlainObjectType): EIP12UnsignedDataInput | DataInput {
    return super.toPlainObject(type);
  }
}
