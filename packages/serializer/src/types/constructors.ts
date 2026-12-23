import { type Box, isEmpty, isUndefined } from "@fleet-sdk/common";
import type { AvlTreeData } from "../serializers/avlTreeSerializer";
import { SConstant } from "../sigmaConstant";
import type { SType } from "./base";
import { descriptors } from "./descriptors";
import { SCollType, STupleType } from "./generics";
import { SAvlTreeType, SBoxType, SUnitType } from "./monomorphics";
import {
  SBigIntType,
  SBoolType,
  SByteType,
  SGroupElementType,
  SIntType,
  SLongType,
  SShortType,
  SSigmaPropType
} from "./primitives";

export type BigIntInput = string | bigint;
export type ByteInput = Uint8Array | string;

// Type-only key, never present at runtime.
declare const decoded: unique symbol;

/**
 * A type constructor, such as `SInt` or `SColl(SByte)`.
 *
 * @template T - The input accepted by the constructor.
 * @template S - The type returned by the constructor. For collections, it's the element type.
 * @template C - The constant that decoding a value of this type returns.
 */
export type SConstructor<
  T = unknown,
  S extends SType = SType | SCollType<SType>,
  C extends SConstant = SConstant
> = {
  (arg?: T): S;
  readonly [decoded]?: C;
};

// oxlint-disable-next-line typescript/no-explicit-any
type Any = any;

// oxlint-disable-next-line typescript/prefer-function-type -- constructor signature
type Constructable<T = Any> = { new (...args: Any): T };
type GenericProxyArgs<R> = R extends (...args: Any) => unknown ? Parameters<R> : [];

type SProxy<T extends SType, I, O = I, D = O> = {
  (value: I): SConstant<O, T>;
  (value?: I): T;
  readonly [decoded]?: SConstant<D, T>;
};

/**
 * Creates a proxy for monomorphic types, this allows constructor
 * functions to be equivalent to their corresponding type.
 *
 * This function will return one instance of `ctor` if not params as set.
 * Otherwise it will return an `SigmaConstant` instance of `ctor` type.
 *
 * @example
 * // SInt is a proxy for SIntType
 * (intConstant instanceof SInt) === true
 * (intConstant instanceof SIntType) === true
 * @param ctor Class to be proxied.
 * @param cache If defined, proxy will return this instead of a new instance of `ctor`.
 * @param forceConstruction If true, bypasses the constant creation and returns a type.
 * @returns
 */
function monoProxy<T extends SType, I, O = I, D = O>(
  ctor: Constructable<T>,
  cache?: T,
  forceConstruction?: boolean
): SProxy<T, I, O, D> {
  return new Proxy(ctor, {
    apply: (target, _, args) => {
      const instance = cache ?? new target();
      if (!forceConstruction && isEmpty(args)) return instance;

      return new (SConstant as Constructable)(instance, ...args);
    }
  }) as Any;
}

/**
 * Creates a proxy for generic types.
 */
function genericProxy<T extends SType, R>(
  ctor: Constructable<T>,
  handler: (target: Constructable<T>, thisArgs: unknown, args: GenericProxyArgs<R>) => unknown
) {
  return new Proxy(ctor, {
    apply: handler
  }) as R;
}

export const SByte = monoProxy<SByteType, number>(SByteType, descriptors.byte);

export const SBool = monoProxy<SBoolType, boolean>(SBoolType, descriptors.bool);

export const SShort = monoProxy<SShortType, number>(SShortType, descriptors.short);

export const SInt = monoProxy<SIntType, number>(SIntType, descriptors.int);

export const SLong = monoProxy<SLongType, BigIntInput, bigint>(SLongType, descriptors.long);

export const SBigInt = monoProxy<SBigIntType, BigIntInput, bigint>(SBigIntType, descriptors.bigInt);

export const SGroupElement = monoProxy<SGroupElementType, ByteInput, Uint8Array>(
  SGroupElementType,
  descriptors.groupElement
);

// Decodes to raw bytes: the public key of a ProveDlog, or any other proposition serialized.
export const SSigmaProp = monoProxy<
  SSigmaPropType,
  SConstant<Uint8Array>,
  SConstant<Uint8Array>,
  Uint8Array
>(SSigmaPropType, descriptors.sigmaProp);

type SUnit = () => SConstant<undefined, SUnitType>;
export const SUnit = monoProxy(SUnitType, undefined, true) as unknown as SUnit;

type SBox = (value?: Box) => SConstant<Box<bigint>, SBoxType>;
export const SBox = monoProxy(SBoxType, undefined, true) as unknown as SBox;

type SAvlTree = (value?: AvlTreeData) => SConstant<AvlTreeData, SAvlTreeType>;
export const SAvlTree = monoProxy(SAvlTreeType, undefined, true) as unknown as SAvlTree;

type DecodedColl<C> =
  C extends SConstant<infer D, infer T> ? SConstant<DecodedElements<D, T>, SCollType<T>> : never;

// The data is unknown if the element type is, since bytes don't decode to an array.
type DecodedElements<D, T extends SType> = SType extends T
  ? unknown
  : T extends SByteType
    ? Uint8Array
    : D[];

type DecodedPair<L, R> =
  L extends SConstant<infer LD, infer LT>
    ? R extends SConstant<infer RD, infer RT>
      ? SConstant<[LD, RD], STupleType<[LT, RT]>>
      : never
    : never;

type SColl = {
  <D, T extends SByteType>(
    type: SConstructor<D, T>,
    elements: ByteInput | D[]
  ): SConstant<Uint8Array, T>;
  <D, T extends SByteType>(
    type: SConstructor<D, T>,
    elements: ByteInput[]
  ): SConstant<Uint8Array[], T>;

  <D, T extends SType, C extends SConstant = SConstant>(
    type: SConstructor<D, T, C>
  ): SConstructor<D[], T, DecodedColl<C>>;
  <D, T extends SType>(type: SConstructor<D, T>, elements: D[]): SConstant<D[], T>;
};

export const SColl = genericProxy<SCollType, SColl>(SCollType, (target, _, args) => {
  const [type, elements] = args;
  const elementsType = type();
  if (isUndefined(elements)) return () => new target(elementsType);

  return new SConstant(new target(elementsType), elements);
});

/**
 * Creates a tuple constant from two or more constants. For pairs, prefer {@link SPair},
 * which preserves the types of the items.
 */
export function STuple(...items: SConstant[]) {
  return new SConstant(
    new STupleType(items.map((x) => x.type)),
    items.map((x) => x.data)
  );
}

type ByteInputOr<D, T extends SType> = T extends SByteType ? ByteInput | D : D;
type SPair = {
  <L, R>(left: SConstant<L>, right: SConstant<R>): SConstant<[L, R], STupleType>;
  <
    LD,
    RD,
    LT extends SType,
    RT extends SType,
    LC extends SConstant = SConstant,
    RC extends SConstant = SConstant
  >(
    left: SConstructor<LD, LT, LC>,
    right: SConstructor<RD, RT, RC>
  ): SConstructor<
    [ByteInputOr<LD, LT>, ByteInputOr<RD, RT>],
    SType | SCollType<SType>,
    DecodedPair<LC, RC>
  >;
};

export const SPair = genericProxy<STupleType, SPair>(STupleType, (target, _, args) => {
  const [left, right] = args;

  if (typeof left === "function" && typeof right === "function") {
    return () => new target([left(), right()]);
  }

  if (left instanceof SConstant && right instanceof SConstant) {
    return new SConstant(new target([left.type, right.type]), [left.data, right.data]);
  }

  throw new Error("Invalid tuple declaration.");
});
