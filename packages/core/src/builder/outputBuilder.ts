import {
  type Amount,
  type Box,
  type BoxCandidate,
  type ErgoTreeHex,
  type HexString,
  type NewToken,
  type NonMandatoryRegisters,
  type OneOrMore,
  type TokenAmount,
  type TokenId,
  type UnsignedInput,
  _0n,
  _1n,
  areRegistersDenselyPacked,
  ensureBigInt,
  isDefined,
  isEmpty,
  isHex,
  isUndefined
} from "@fleet-sdk/common";
import { utf8 } from "@fleet-sdk/crypto";
import { SByte, SColl, type SConstant, estimateBoxSize } from "@fleet-sdk/serializer";
import {
  InsufficientTokenAmount,
  InvalidRegistersPacking,
  UndefinedCreationHeight
} from "../errors";
import { ErgoAddress, type ErgoBox, ErgoTree, type ErgoUnsignedInput } from "../models";
import { type TokenAddOptions, TokensCollection } from "../models/collections/tokensCollection";
import { ErgoBoxCandidate } from "../models/ergoBoxCandidate";

export const BOX_VALUE_PER_BYTE = BigInt(360);
export const SAFE_MIN_BOX_VALUE = BigInt(1000000);

export type BoxValueEstimationCallback = (outputBuilder: OutputBuilder) => bigint;
export type TransactionOutputFlags = { change: boolean };

export function estimateMinBoxValue(valuePerByte = BOX_VALUE_PER_BYTE): BoxValueEstimationCallback {
  return (output) => {
    return BigInt(output.estimateSize()) * valuePerByte;
  };
}

/** Largest height a box can hold (max signed 32-bit integer), 5 bytes when VLQ-encoded. */
const MAX_CREATION_HEIGHT = 0x7fffffff;
const DUMB_TOKEN_ID = "0000000000000000000000000000000000000000000000000000000000000000";

export class OutputBuilder {
  readonly #address: ErgoAddress;
  #tokens: TokensCollection;
  #value!: bigint;
  #valueEstimator?: BoxValueEstimationCallback;
  #creationHeight?: number;
  #registers: NonMandatoryRegisters;
  #flags: TransactionOutputFlags = { change: false };

  constructor(
    value: Amount | BoxValueEstimationCallback,
    recipient: ErgoAddress | ErgoTree | string,
    creationHeight?: number
  ) {
    this.setValue(value);

    this.#creationHeight = creationHeight;
    this.#tokens = new TokensCollection();
    this.#registers = {};
    this.#flags = { change: false };

    if (typeof recipient === "string") {
      this.#address = isHex(recipient)
        ? ErgoAddress.fromErgoTree(recipient)
        : ErgoAddress.fromBase58(recipient);
    } else if (recipient instanceof ErgoTree) {
      this.#address = recipient.toAddress();
    } else {
      this.#address = recipient;
    }
  }

  get value(): bigint {
    return isDefined(this.#valueEstimator) ? this.#valueEstimator(this) : this.#value;
  }

  get address(): ErgoAddress {
    return this.#address;
  }

  get ergoTree(): ErgoTreeHex {
    return this.#address.ergoTree;
  }

  get creationHeight(): number | undefined {
    return this.#creationHeight;
  }

  get assets(): TokensCollection {
    return this.#tokens;
  }

  get additionalRegisters(): NonMandatoryRegisters {
    return this.#registers;
  }

  get minting(): NewToken<bigint> | undefined {
    return this.assets.minting;
  }

  get flags(): TransactionOutputFlags {
    return this.#flags;
  }

  static from(box: Box<Amount> | ErgoBoxCandidate | ErgoBox | ErgoUnsignedInput) {
    return new OutputBuilder(box.value, box.ergoTree)
      .addTokens(box.assets)
      .setAdditionalRegisters(box.additionalRegisters);
  }

  setValue(value: Amount | BoxValueEstimationCallback): OutputBuilder {
    if (typeof value === "function") {
      this.#valueEstimator = value;
    } else {
      this.#value = ensureBigInt(value);
      this.#valueEstimator = undefined;

      if (this.#value <= _0n) {
        throw new Error("An UTxO cannot be created without a minimum required amount.");
      }
    }

    return this;
  }

  setFlags(flags: Partial<TransactionOutputFlags>): OutputBuilder {
    this.#flags = { ...this.#flags, ...flags };
    return this;
  }

  addTokens(
    tokens: OneOrMore<TokenAmount<Amount>> | TokensCollection,
    options?: TokenAddOptions
  ): OutputBuilder {
    if (tokens instanceof TokensCollection) {
      this.#tokens.add(tokens.toArray(), options);
    } else {
      this.#tokens.add(tokens, options);
    }

    return this;
  }

  addNfts(...tokenIds: TokenId[]): OutputBuilder {
    const tokens = tokenIds.map((tokenId) => ({ tokenId, amount: _1n }));
    return this.addTokens(tokens);
  }

  mintToken(token: NewToken<Amount>): OutputBuilder {
    if (ensureBigInt(token.amount) <= _0n) {
      throw new RangeError("Minting token amount must be greater than zero.");
    }

    this.assets.mint(token);
    return this;
  }

  setCreationHeight(height: number, options?: { replace: boolean }): OutputBuilder {
    if (
      isUndefined(options) ||
      options.replace === true ||
      (options.replace === false && isUndefined(this.#creationHeight))
    ) {
      this.#creationHeight = height;
    }

    return this;
  }

  setAdditionalRegisters(registers: NonMandatoryRegisters<ConstantInput>): OutputBuilder {
    for (const key in registers) {
      const r = registers[key as keyof NonMandatoryRegisters];
      if (!r) continue;

      this.#registers[key as keyof NonMandatoryRegisters] = typeof r === "string" ? r : r.toHex();
    }

    return this;
  }

  eject(ejector: (context: { tokens: TokensCollection }) => void): OutputBuilder {
    ejector({ tokens: this.#tokens });
    return this;
  }

  clone(): OutputBuilder {
    const copy = new OutputBuilder(
      this.#valueEstimator ?? this.#value,
      this.#address,
      this.#creationHeight
    )
      .setAdditionalRegisters(this.#registers)
      .setFlags(this.#flags);

    copy.#tokens = this.#tokens.clone();

    return copy;
  }

  build(transactionInputs?: UnsignedInput[] | Box<Amount>[]): ErgoBoxCandidate {
    if (!areRegistersDenselyPacked(this.#registers)) throw new InvalidRegistersPacking();

    const minting = this.minting;
    if (minting && minting.amount <= _0n) {
      throw new Error("A minted token must have a positive amount.");
    }

    const tokens = this.assets.toArray(transactionInputs?.[0]?.boxId).filter((token) => {
      if (token.amount < _0n) {
        throw new InsufficientTokenAmount(
          `Token '${token.tokenId}' has a negative amount in the output: ${token.amount}.`
        );
      }

      return token.amount > _0n;
    });

    this.#registers = this.#resolveRegisters();

    if (isUndefined(this.creationHeight)) throw new UndefinedCreationHeight();

    return new ErgoBoxCandidate(
      {
        value: this.value,
        ergoTree: this.ergoTree,
        creationHeight: this.creationHeight,
        assets: tokens,
        additionalRegisters: this.additionalRegisters
      },
      this.#flags
    );
  }

  /**
   * Estimates the size of the box in bytes. If the creation height is not set, the largest
   * possible one is assumed, so the box can't outgrow the estimate once its height is known.
   */
  estimateSize(value = SAFE_MIN_BOX_VALUE): number {
    const plainBoxObject: BoxCandidate<bigint> = {
      value,
      ergoTree: this.ergoTree,
      creationHeight: this.creationHeight ?? MAX_CREATION_HEIGHT,
      assets: this.#tokens.toArray(DUMB_TOKEN_ID),
      additionalRegisters: this.#resolveRegisters()
    };

    return estimateBoxSize(plainBoxObject);
  }

  /**
   * Returns the registers the box will be built with: the ones explicitly set or, if there
   * are none and a token is being minted, the EIP-4 token metadata.
   */
  #resolveRegisters(): NonMandatoryRegisters {
    const minting = this.minting;
    if (!minting || !isEmpty(this.#registers)) return this.#registers;

    return {
      R4: SColl(SByte, utf8.decode(minting.name || "")).toHex(),
      R5: SColl(SByte, utf8.decode(minting.description || "")).toHex(),
      R6: SColl(SByte, utf8.decode(minting.decimals?.toString() || "0")).toHex()
    };
  }
}

export type ConstantInput = SConstant | HexString;

export type OnlyR4Register<T = HexString> = {
  R4: T;
} & NonMandatoryRegisters<T>;

export type R4ToR5Registers<T = HexString> = {
  R4: T;
  R5: T;
} & NonMandatoryRegisters<T>;

export type R4ToR6Registers<T = HexString> = {
  R4: T;
  R5: T;
  R6: T;
} & NonMandatoryRegisters<T>;

export type R4ToR7Registers<T = HexString> = {
  R4: T;
  R5: T;
  R6: T;
  R7: T;
} & NonMandatoryRegisters<T>;

export type R4ToR8Registers<T = HexString> = {
  R4: T;
  R5: T;
  R6: T;
  R7: T;
  R8: T;
} & NonMandatoryRegisters<T>;

export type R4ToR9Registers<T = HexString> = {
  R4: T;
  R5: T;
  R6: T;
  R7: T;
  R8: T;
  R9: T;
} & NonMandatoryRegisters<T>;
