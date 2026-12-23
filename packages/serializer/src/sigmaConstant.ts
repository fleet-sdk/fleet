import type { Box } from "@fleet-sdk/common";
import { type ByteInput, hex } from "@fleet-sdk/crypto";
import { SigmaByteReader, SigmaByteWriter, estimateVLQSize } from "./coders";
import { estimateBoxSize } from "./serializers/boxSerializer";
import { dataSerializer } from "./serializers/dataSerializer";
import { typeSerializer } from "./serializers/typeSerializer";
import type { SConstructor, SType } from "./types";
import { descriptors, isColl, isSameType, isTuple } from "./types/descriptors";

export const MAX_CONSTANT_LENGTH = 4096;

export class SConstant<D = unknown, T extends SType = SType> {
  readonly #type: T;
  readonly #data: D;
  #bytes?: Uint8Array;

  constructor(type: T, data: D) {
    this.#type = type;
    this.#data = type.coerce(data) as D;
  }

  static from<D, T extends SType = SType>(bytes: ByteInput | SigmaByteReader): SConstant<D, T> {
    const reader = bytes instanceof SigmaByteReader ? bytes : new SigmaByteReader(bytes);
    if (reader.isEmpty) throw new Error("Empty constant bytes.");

    const start = reader.cursor;
    const type = typeSerializer.deserialize(reader);
    const data = dataSerializer.deserialize(type, reader);
    return new SConstant(type as T, data as D).#withBytes(reader.bytes.slice(start, reader.cursor));
  }

  #withBytes(bytes: Uint8Array): SConstant<D, T> {
    this.#bytes = bytes;
    return this;
  }

  get type(): T {
    return this.#type;
  }

  get data(): D {
    return this.#data;
  }

  /**
   * Returns the serialized representation of the current instance as a `Uint8Array`.
   * If the bytes have already been computed and cached, returns the cached value.
   * Otherwise, serializes the instance and returns the resulting bytes.
   */
  get bytes(): Uint8Array {
    if (this.#bytes) return this.#bytes;
    return this.serialize();
  }

  /**
   * Serializes the current object into a `Uint8Array`.
   */
  serialize(): Uint8Array {
    const writer = new SigmaByteWriter(guessConstantBytesSize(this.type, this.data));
    typeSerializer.serialize(this.type, writer);
    dataSerializer.serialize(this.data, this.type, writer);

    this.#bytes = writer.toBytes();
    return this.#bytes;
  }

  /**
   * @deprecated use `serialize` instead. It will be removed in v1.0.0.
   */
  toBytes(): Uint8Array {
    return this.serialize();
  }

  toHex(): string {
    return hex.encode(this.bytes);
  }
}

function guessConstantBytesSize(type: SType, data?: unknown): number {
  return estimateTypeSize(type) + estimateDataSize(type, data);
}

function estimateTypeSize(type: SType): number {
  if (isColl(type)) {
    if (type.elementsType.embeddable) return 1;
    if (isColl(type.elementsType) && type.elementsType.elementsType.embeddable) return 1;
    return 1 + estimateTypeSize(type.elementsType);
  }

  if (isTuple(type)) {
    const len = type.elementsType.length;
    let size = len > 4 ? 1 + estimateVLQSize(len) : 1;
    for (const el of type.elementsType) {
      size += estimateTypeSize(el);
    }

    return size;
  }

  return 1;
}

function estimateDataSize(type: SType, data: unknown): number {
  switch (type.code) {
    case descriptors.bool.code:
    case descriptors.byte.code:
      return 1;
    case descriptors.short.code:
      return 8;
    case descriptors.int.code:
      return 16;
    case descriptors.long.code:
      return 32;
    case descriptors.bigInt.code:
      return 64;
    case descriptors.groupElement.code:
      return 33;
    case descriptors.sigmaProp.code:
      // raw propositions have variable length, otherwise it's a ProveDlog
      return data instanceof Uint8Array ? 1 + data.length : 35;
    case descriptors.unit.code:
      return 0;
    case descriptors.avlTree.code:
      return 64;
    case descriptors.box.code:
      return estimateBoxSize(data as Box);
  }

  if (isColl(type)) {
    const items = data as Uint8Array | unknown[];
    const len = items.length;
    let size = estimateVLQSize(len);

    if (type.elementsType.code === descriptors.byte.code) {
      return size + len;
    }

    if (type.elementsType.code === descriptors.bool.code) {
      return size + Math.ceil(len / 8);
    }

    for (let i = 0; i < len; i++) {
      size += estimateDataSize(type.elementsType, items[i]);
    }

    return size;
  }

  if (isTuple(type)) {
    const items = data as unknown[];
    let size = 0;
    for (let i = 0; i < type.elementsType.length; i++) {
      size += estimateDataSize(type.elementsType[i], items[i]);
    }

    return size;
  }

  return MAX_CONSTANT_LENGTH;
}

/**
 * Decodes a byte input into a Sigma constant of type `SConstant<D, T>`.
 *
 * The type parameters are not checked at runtime, use {@link decodeAs} to check the type.
 *
 * @template D - The data type of the constant.
 * @template T - The type of the constant.
 * @param value - The value to decode.
 * @returns The decoded constant or `undefined` if the value is `undefined` or decoding fails.
 */
export function decode<D = unknown, T extends SType = SType>(
  value?: ByteInput
): SConstant<D, T> | undefined {
  if (value === undefined) return;

  try {
    return SConstant.from<D, T>(value);
  } catch {
    return;
  }
}

/**
 * Fails when more data is expected at the end of the input. The base reader returns zero
 * for a VLQ integer there, so a truncated constant could pass for a valid one.
 */
class StrictSigmaByteReader extends SigmaByteReader {
  override get isEmpty(): boolean {
    if (super.isEmpty) throw new RangeError("Unexpected end of input.");
    return false;
  }
}

/**
 * Decodes a byte input into a Sigma constant, only if it is of the expected type.
 *
 * The whole type must match, including nested ones, and no conversion is made. Only the type
 * is checked, not the contents, such as the length of a collection.
 *
 * @example
 * decodeAs(box.additionalRegisters.R4, SLong)?.data; // bigint | undefined
 * decodeAs(box.additionalRegisters.R5, SColl(SByte))?.data; // Uint8Array | undefined
 *
 * @param value - The value to decode.
 * @param type - The constructor of the expected type, such as `SLong` or `SColl(SLong)`.
 * @returns The decoded constant or `undefined` if the value is `undefined`, malformed,
 * truncated, or of another type.
 */
export function decodeAs<C extends SConstant>(
  value: ByteInput | undefined,
  type: SConstructor<never, SType, C>
): C | undefined {
  if (value === undefined) return;

  try {
    const constant = SConstant.from(new StrictSigmaByteReader(value));
    return isSameType(constant.type, type()) ? (constant as C) : undefined;
  } catch {
    return;
  }
}

/**
 * Returns the `SType` of the given value.
 *
 * @param value - The value to check the SType of.
 * @returns The SType of the value, or `undefined` if the value is `undefined` or
 * deserialization fails.
 */
export function stypeof(value?: ByteInput): SType | undefined {
  if (!value) return;

  try {
    return typeSerializer.deserialize(new SigmaByteReader(value));
  } catch {
    return;
  }
}

/** @deprecated use `decode` instead. It will be removed in v1.0.0. */
export function parse<T>(constant: ByteInput): T;
/** @deprecated use `decode` instead. It will be removed in v1.0.0. */
export function parse<T>(constant: ByteInput, mode: "strict"): T;
/** @deprecated use `decode` instead. It will be removed in v1.0.0. */
export function parse<T>(constant: ByteInput | undefined, mode: "safe"): T | undefined;
/** @deprecated use `decode` instead. It will be removed in v1.0.0. */
export function parse<T>(constant: ByteInput | undefined, mode: "strict" | "safe" = "strict") {
  if (mode === "strict") return SConstant.from<T>(constant ?? "").data;
  if (!constant) return;

  try {
    return SConstant.from<T>(constant).data;
  } catch {
    return;
  }
}
