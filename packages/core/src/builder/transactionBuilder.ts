import {
  type Amount,
  type Base58String,
  type Box,
  type BoxSummary,
  type CollectionAddOptions,
  FEE_CONTRACT,
  type HexString,
  Network,
  type NewToken,
  type OneOrMore,
  RECOMMENDED_MIN_FEE_VALUE,
  type TokenAmount,
  _0n,
  chunk,
  ensureBigInt,
  first,
  isDefined,
  isEmpty,
  isHex,
  isUndefined,
  some,
  sumBy,
  utxoDiff,
  utxoSum
} from "@fleet-sdk/common";
import { estimateBoxSize } from "@fleet-sdk/serializer";
import {
  InsufficientBoxValue,
  InsufficientInputs,
  InvalidInput,
  MalformedTransaction,
  NotAllowedTokenBurning,
  NotFoundError
} from "../errors";
import { NonStandardizedMinting } from "../errors/nonStandardizedMinting";
import { ErgoAddress, InputsCollection, OutputsCollection, TokensCollection } from "../models";
import type { ErgoBoxCandidate } from "../models/ergoBoxCandidate";
import type { ContextVarResolutionContext } from "../models/ergoUnsignedInput";
import { ErgoUnsignedTransaction } from "../models/ergoUnsignedTransaction";
import {
  type BoxValueEstimationCallback,
  OutputBuilder,
  estimateMinBoxValue
} from "./outputBuilder";
import { type FleetPluginContext, createPluginContext } from "./pluginContext";
import { BoxSelector } from "./selector";
import { TransactionBuilderSettings } from "./transactionBuilderSettings";

const DUMB_TRANSACTION_ID = "00".repeat(32);

type PluginListItem = { execute: FleetPlugin; pending: boolean };
type SelectorSettings = Omit<BoxSelector<Box<bigint>>, "select">;
export type ConfigureCallback = (settings: TransactionBuilderSettings) => void;
export type SelectorCallback = (selector: SelectorSettings) => void;
export type FleetPlugin = (context: FleetPluginContext) => void;
export type CollectionLike<T> = { toArray(): T[] };

type EjectorContext = {
  inputs: InputsCollection;
  dataInputs: InputsCollection;
  outputs: OutputsCollection;
  burning: TokensCollection | undefined;
  settings: TransactionBuilderSettings;
  selection: (selectorCallBack: SelectorCallback) => void;
};

/**
 * Options for including inputs in the transaction builder
 */
type InputsInclusionOptions = {
  /**
   * If true, all the inputs will be included in the
   * transaction while preserving the original order.
   */
  ensureInclusion?: boolean;
};

export class TransactionBuilder {
  readonly #inputs: InputsCollection;
  readonly #dataInputs: InputsCollection;
  readonly #outputs: OutputsCollection;
  readonly #settings: TransactionBuilderSettings;

  #creationHeight: number;
  #ensureInclusion?: Set<string>;
  #selectorCallbacks?: SelectorCallback[];
  #changeAddress?: ErgoAddress;
  #feeAmount?: bigint;
  #burning?: TokensCollection;
  #plugins?: PluginListItem[];

  constructor(creationHeight: number) {
    this.#inputs = new InputsCollection();
    this.#dataInputs = new InputsCollection();
    this.#outputs = new OutputsCollection();
    this.#settings = new TransactionBuilderSettings();
    this.#creationHeight = creationHeight;
  }

  get inputs(): InputsCollection {
    return this.#inputs;
  }

  get dataInputs(): InputsCollection {
    return this.#dataInputs;
  }

  get outputs(): OutputsCollection {
    return this.#outputs;
  }

  get changeAddress(): ErgoAddress | undefined {
    return this.#changeAddress;
  }

  get fee(): bigint | undefined {
    return this.#feeAmount;
  }

  get burning(): TokensCollection | undefined {
    return this.#burning;
  }

  get settings(): TransactionBuilderSettings {
    return this.#settings;
  }

  get creationHeight(): number {
    return this.#creationHeight;
  }

  /**
   * Syntax sugar to be used in composition with another methods
   *
   * @example
   * ```
   * new TransactionBuilder(height)
   *   .from(inputs)
   *   .and.from(otherInputs);
   * ```
   */
  get and(): TransactionBuilder {
    return this;
  }

  atHeight(height: number): TransactionBuilder {
    this.#creationHeight = height;
    return this;
  }

  from(
    inputs: OneOrMore<Box<Amount>> | CollectionLike<Box<Amount>>,
    options: InputsInclusionOptions = { ensureInclusion: false }
  ): TransactionBuilder {
    const items = isCollectionLike(inputs) ? inputs.toArray() : inputs;
    if (options.ensureInclusion) this.#ensureInclusionOf(items);

    this.#inputs.add(items);
    return this;
  }

  #ensureInclusionOf(inputs: OneOrMore<Box<Amount>>): void {
    if (!this.#ensureInclusion) this.#ensureInclusion = new Set();

    if (Array.isArray(inputs)) {
      for (const input of inputs) this.#ensureInclusion.add(input.boxId);
    } else {
      this.#ensureInclusion.add(inputs.boxId);
    }
  }

  to(outputs: OneOrMore<OutputBuilder>, options?: CollectionAddOptions): TransactionBuilder {
    this.#outputs.add(outputs, options);
    return this;
  }

  withDataFrom(
    dataInputs: OneOrMore<Box<Amount>>,
    options?: CollectionAddOptions
  ): TransactionBuilder {
    this.#dataInputs.add(dataInputs, options);

    return this;
  }

  sendChangeTo(address: ErgoAddress | Base58String | HexString): TransactionBuilder {
    if (typeof address === "string") {
      this.#changeAddress = isHex(address)
        ? ErgoAddress.fromErgoTree(address, Network.Mainnet)
        : ErgoAddress.fromBase58(address);
    } else {
      this.#changeAddress = address;
    }

    return this;
  }

  payFee(amount: Amount): TransactionBuilder {
    this.#feeAmount = ensureBigInt(amount);
    return this;
  }

  payMinFee(): TransactionBuilder {
    this.payFee(RECOMMENDED_MIN_FEE_VALUE);
    return this;
  }

  burnTokens(tokens: OneOrMore<TokenAmount<Amount>>): TransactionBuilder {
    const items = Array.isArray(tokens) ? tokens : [tokens];
    for (const token of items) {
      if (ensureBigInt(token.amount) <= _0n) {
        throw new RangeError("Token burning amount must be greater than zero.");
      }
    }

    if (!this.#burning) this.#burning = new TokensCollection();
    this.#burning.add(items);
    return this;
  }

  configure(callback: ConfigureCallback): TransactionBuilder {
    callback(this.#settings);
    return this;
  }

  configureSelector(selectorCallback: SelectorCallback): TransactionBuilder {
    if (isUndefined(this.#selectorCallbacks)) this.#selectorCallbacks = [];
    this.#selectorCallbacks.push(selectorCallback);
    return this;
  }

  extend(plugins: FleetPlugin): TransactionBuilder {
    if (!this.#plugins) this.#plugins = [];
    this.#plugins.push({ execute: plugins, pending: true });
    return this;
  }

  eject(ejector: (context: EjectorContext) => void): TransactionBuilder {
    ejector({
      inputs: this.inputs,
      dataInputs: this.dataInputs,
      outputs: this.outputs,
      burning: this.burning,
      settings: this.settings,
      selection: (selectorCallback: SelectorCallback) => {
        this.configureSelector(selectorCallback);
      }
    });

    return this;
  }

  build(): ErgoUnsignedTransaction {
    if (some(this.#plugins)) {
      const context = createPluginContext(this);
      for (const plugin of this.#plugins) {
        if (plugin.pending) {
          plugin.execute(context);
          plugin.pending = false;
        }
      }
    }

    const mintingInfo = this.#getMintingInfo();
    if (mintingInfo) {
      if (this.#isMoreThanOneTokenBeingMinted()) {
        throw new MalformedTransaction("only one token can be minted per transaction.");
      }

      if (
        isDefined(mintingInfo.token.tokenId) &&
        this.#isTokenPresentInOtherOutputs(mintingInfo.output, mintingInfo.token.tokenId)
      ) {
        throw new NonStandardizedMinting(
          "EIP-4 tokens cannot be minted from outside of the minting box."
        );
      }
    }

    const originalOutputs = this.outputs.toArray();
    const outputs = new OutputsCollection(
      originalOutputs.map((output) =>
        output.clone().setCreationHeight(this.#creationHeight, { replace: false })
      )
    );

    if (isDefined(this.#feeAmount)) {
      outputs.add(new OutputBuilder(this.#feeAmount, FEE_CONTRACT, this.#creationHeight));
    }

    const selector = new BoxSelector(this.inputs.toArray());
    if (this.#ensureInclusion?.size) {
      selector.ensureInclusion(Array.from(this.#ensureInclusion));
    }

    if (some(this.#selectorCallbacks)) {
      for (const selectorCallBack of this.#selectorCallbacks) {
        selectorCallBack(selector);
      }
    }

    const target = some(this.#burning)
      ? outputs.sum({ tokens: this.#burning.toArray() })
      : outputs.sum();
    let inputs = selector.select(target);

    if (isEmpty(inputs)) {
      throw new MalformedTransaction("at least one input is required.");
    }

    if (isDefined(this.#changeAddress)) {
      const changeAddress = this.#changeAddress;
      const firstInputId = inputs[0].boxId;
      const manualMintingTokenId = target.tokens.some((x) => x.tokenId === firstInputId)
        ? firstInputId
        : undefined;

      if (manualMintingTokenId) {
        target.tokens = target.tokens.filter((x) => x.tokenId !== manualMintingTokenId);
        selector.ensureInclusion(manualMintingTokenId);
      }

      const createChangeBox = (
        value: Amount | BoxValueEstimationCallback,
        tokens: TokenAmount<bigint>[] = []
      ) =>
        new OutputBuilder(value, changeAddress, this.#creationHeight)
          .addTokens(tokens)
          .setFlags({ change: true });

      const minChangeValue = estimateMinBoxValue(this.settings.valuePerByte);
      const createTokenChangeBoxes = (tokens: TokenAmount<bigint>[]) =>
        chunk(tokens, this.settings.maxTokensPerChangeBox).map((x) =>
          createChangeBox(minChangeValue, x)
        );

      const minErgChangeValue = createChangeBox(minChangeValue).value;

      const getMinRequiredNanoErgs = (change: BoxSummary): bigint => {
        if (some(change.tokens)) {
          const tokensMinValue = sumBy(createTokenChangeBoxes(change.tokens), (x) => x.value);

          if (this.settings.shouldIsolateErgOnChange && change.nanoErgs > tokensMinValue) {
            return tokensMinValue + minErgChangeValue;
          }

          return tokensMinValue;
        }

        return change.nanoErgs > _0n ? minErgChangeValue : _0n;
      };

      let change = utxoDiff(utxoSum(inputs), target);
      let minRequiredNanoErgs = getMinRequiredNanoErgs(change);

      while (minRequiredNanoErgs > change.nanoErgs) {
        inputs = selector.select({
          nanoErgs: target.nanoErgs + minRequiredNanoErgs,
          tokens: target.tokens
        });

        change = utxoDiff(utxoSum(inputs), target);
        minRequiredNanoErgs = getMinRequiredNanoErgs(change);
      }

      const changeBoxes = createTokenChangeBoxes(change.tokens);
      change.nanoErgs -= sumBy(changeBoxes, (x) => x.value);

      if (change.nanoErgs > _0n) {
        if (!changeBoxes.length || this.settings.shouldIsolateErgOnChange) {
          changeBoxes.unshift(createChangeBox(change.nanoErgs));
        } else {
          const firstChangeBox = first(changeBoxes);
          firstChangeBox.setValue(firstChangeBox.value + change.nanoErgs);
        }
      }

      outputs.add(changeBoxes);
    }

    if (outputs.isEmpty) {
      throw new MalformedTransaction("at least one output is required.");
    }

    if (
      mintingInfo &&
      isUndefined(mintingInfo.token.tokenId) &&
      this.#isTokenPresentInOtherOutputs(mintingInfo.output, inputs[0].boxId)
    ) {
      throw new NonStandardizedMinting(
        "EIP-4 tokens cannot be minted from outside of the minting box."
      );
    }

    for (const input of inputs) {
      if (!input.isValid()) throw new InvalidInput(input.boxId);
    }

    const buildedOutputs = outputs.toArray().map((output) => output.build(inputs));

    const resolutionContext: ContextVarResolutionContext = {
      outputIndex: (output) => {
        // clones keep the order of the originals, and fee and change are only appended after them
        const index = originalOutputs.indexOf(output);
        if (index === -1) {
          throw new NotFoundError(
            "Can't get the output index: the output is not present in the transaction."
          );
        }

        return index;
      }
    };

    const unsignedTransaction = new ErgoUnsignedTransaction(
      inputs.map((input) => input.resolveContextExtension(resolutionContext)),
      this.dataInputs.toArray().map((input) => input.resolveContextExtension(resolutionContext)),
      buildedOutputs,
      this
    );

    let burning = unsignedTransaction.burning;
    if (burning.nanoErgs > _0n) {
      throw new MalformedTransaction("it's not possible to burn ERG.");
    }

    if (burning.nanoErgs < _0n) {
      throw new InsufficientInputs({ nanoErgs: -burning.nanoErgs });
    }

    if (some(burning.tokens) && some(this.#burning)) {
      burning = utxoDiff(burning, {
        nanoErgs: _0n,
        tokens: this.#burning.toArray()
      });
    }

    if (!this.#settings.canBurnTokens && some(burning.tokens)) {
      throw new NotAllowedTokenBurning();
    }

    if (!this.#settings.canCreateDustOutputs) this.#ensureMinBoxValues(buildedOutputs);

    return unsignedTransaction;
  }

  #ensureMinBoxValues(outputs: ErgoBoxCandidate[]): void {
    for (const [index, output] of outputs.entries()) {
      // the id is only a placeholder: it has a fixed size, so the box size is exact
      const size = estimateBoxSize(output.toBox(DUMB_TRANSACTION_ID, index));
      const minValue = BigInt(size) * this.#settings.valuePerByte;
      if (output.value < minValue) throw new InsufficientBoxValue(index, output.value, minValue);
    }
  }

  #getMintingInfo(): { output: OutputBuilder; token: NewToken<bigint> } | undefined {
    for (const output of this.#outputs) {
      if (output.minting) return { output, token: output.minting };
    }

    return;
  }

  #isMoreThanOneTokenBeingMinted(): boolean {
    let mintingCount = 0;

    for (const output of this.#outputs) {
      if (output.minting) {
        mintingCount++;
        if (mintingCount > 1) return true;
      }
    }

    return false;
  }

  #isTokenPresentInOtherOutputs(mintingOutput: OutputBuilder, tokenId: string): boolean {
    for (const output of this.#outputs) {
      if (output !== mintingOutput && output.assets.contains(tokenId)) {
        return true;
      }
    }

    return false;
  }
}

function isCollectionLike<T>(obj: unknown): obj is CollectionLike<T> {
  return (obj as CollectionLike<T>).toArray !== undefined;
}
