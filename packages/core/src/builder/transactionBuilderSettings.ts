import { type Amount, ensureBigInt } from "@fleet-sdk/common";
import { MAX_TOKENS_PER_BOX } from "../models";
import { BOX_VALUE_PER_BYTE } from "./outputBuilder";

export class TransactionBuilderSettings {
  private _maxDistinctTokensPerChangeBox: number;
  private _allowTokenBurning: boolean;
  private _allowTokenBurningFromPlugins: boolean;
  private _isolateErgOnChange: boolean;
  private _allowDustOutputs: boolean;
  private _valuePerByte: bigint;

  constructor() {
    this._maxDistinctTokensPerChangeBox = MAX_TOKENS_PER_BOX;
    this._allowTokenBurning = false;
    this._allowTokenBurningFromPlugins = false;
    this._isolateErgOnChange = false;
    this._allowDustOutputs = false;
    this._valuePerByte = BOX_VALUE_PER_BYTE;
  }

  public get maxTokensPerChangeBox(): number {
    return this._maxDistinctTokensPerChangeBox;
  }

  public get canBurnTokens(): boolean {
    return this._allowTokenBurning;
  }

  public get canBurnTokensFromPlugins(): boolean {
    return this.canBurnTokens || this._allowTokenBurningFromPlugins;
  }

  public get shouldIsolateErgOnChange(): boolean {
    return this._isolateErgOnChange;
  }

  public get canCreateDustOutputs(): boolean {
    return this._allowDustOutputs;
  }

  public get valuePerByte(): bigint {
    return this._valuePerByte;
  }

  /**
   * Define max number of distinct tokens per change box
   */
  public setMaxTokensPerChangeBox(max: number): TransactionBuilderSettings {
    if (!Number.isInteger(max) || max < 1 || max > MAX_TOKENS_PER_BOX) {
      throw new RangeError(
        `Max tokens per change box '${max}' is out of range, it must be an integer between 1 and ${MAX_TOKENS_PER_BOX}.`
      );
    }

    this._maxDistinctTokensPerChangeBox = max;

    return this;
  }

  /**
   * Allows or denies token burning from all contexts
   */
  public allowTokenBurning(allow = true): TransactionBuilderSettings {
    this._allowTokenBurning = allow;

    return this;
  }

  /**
   * Allows or denies token burning **only** from plugins context.
   */
  public allowTokenBurningFromPlugins(allow = true): TransactionBuilderSettings {
    this._allowTokenBurningFromPlugins = allow;

    return this;
  }

  /**
   * If true, it creates an exclusive change box only for ERG.
   * This setting is especially useful for Ledger devices to
   * help on avoiding to hit the max tokens limit per transaction.
   */
  public isolateErgOnChange(isolate = true): TransactionBuilderSettings {
    this._isolateErgOnChange = isolate;

    return this;
  }

  /**
   * Allows or denies outputs holding less than the minimum box value. Nodes reject
   * transactions with such outputs. Change boxes always hold the minimum value.
   */
  public allowDustOutputs(allow = true): TransactionBuilderSettings {
    this._allowDustOutputs = allow;

    return this;
  }

  /**
   * Define minimum nanoERG value per byte for all outputs, including change and fee
   */
  public setValuePerByte(valuePerByte: Amount | number): TransactionBuilderSettings {
    this._valuePerByte = ensureBigInt(valuePerByte);

    return this;
  }
}
