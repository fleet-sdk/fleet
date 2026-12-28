import type { SType } from "./base";
import type { SCollType, SFuncType, SOptionType, STupleType } from "./generics";
import {
  SAnyType,
  SAvlTreeType,
  SBoxType,
  SContextType,
  SGlobalType,
  SHeaderType,
  SPreHeaderType,
  SStringType,
  SUnitType
} from "./monomorphics";
import {
  SBigIntType,
  SBoolType,
  SByteType,
  SGroupElementType,
  SIntType,
  SLongType,
  SShortType,
  SSigmaPropType,
  SUnsignedBigIntType
} from "./primitives";

export const constructorCode = Object.freeze({
  embeddable: 0,

  simpleColl: 1,
  nestedColl: 2,

  option: 3,
  optionCollection: 4,

  pairOne: 5,
  pairTwo: 6,
  symmetricPair: 7,
  genericTuple: 8
});

const MAX_PRIMITIVE_TYPE_CODE = 0x0b;
export const PRIMITIVE_TYPE_RANGE = MAX_PRIMITIVE_TYPE_CODE + 0x01;
const typeCodeOf = (ctor: number) => PRIMITIVE_TYPE_RANGE * ctor;

type Descriptor = { code: number; embeddable: boolean };

const collDescriptor = Object.freeze({
  code: typeCodeOf(constructorCode.simpleColl),
  embeddable: false,
  simpleCollTypeCode: typeCodeOf(constructorCode.simpleColl),
  nestedCollTypeCode: typeCodeOf(constructorCode.nestedColl)
}) satisfies Descriptor;

const optionDescriptor = Object.freeze({
  code: typeCodeOf(constructorCode.option),
  embeddable: false,
  optionCollectionTypeCode: typeCodeOf(constructorCode.optionCollection)
}) satisfies Descriptor;

const tupleDescriptor = Object.freeze({
  code: typeCodeOf(constructorCode.pairOne),
  embeddable: false,
  pairOneTypeCode: typeCodeOf(constructorCode.pairOne),
  pairTwoTypeCode: typeCodeOf(constructorCode.pairTwo),
  tripleTypeCode: typeCodeOf(constructorCode.pairTwo),
  symmetricPairTypeCode: typeCodeOf(constructorCode.symmetricPair),
  quadrupleTypeCode: typeCodeOf(constructorCode.symmetricPair),
  genericTupleTypeCode: typeCodeOf(constructorCode.genericTuple)
}) satisfies Descriptor;

const typeVarDescriptor = Object.freeze({
  code: 0x67,
  embeddable: false
} as const) satisfies Descriptor;

const funcDescriptor = Object.freeze({
  code: 0x70,
  embeddable: false
} as const) satisfies Descriptor;

export const descriptors = {
  bool: new SBoolType(),
  byte: new SByteType(),
  short: new SShortType(),
  int: new SIntType(),
  long: new SLongType(),
  bigInt: new SBigIntType(),
  groupElement: new SGroupElementType(),
  sigmaProp: new SSigmaPropType(),
  unsignedBigInt: new SUnsignedBigIntType(),
  unit: new SUnitType(),
  box: new SBoxType(),
  avlTree: new SAvlTreeType(),
  any: new SAnyType(),
  context: new SContextType(),
  string: new SStringType(),
  header: new SHeaderType(),
  preHeader: new SPreHeaderType(),
  global: new SGlobalType(),
  typeVar: typeVarDescriptor,
  func: funcDescriptor,
  coll: collDescriptor,
  option: optionDescriptor,
  tuple: tupleDescriptor
} satisfies { [key: string]: Descriptor };

export function isColl(type: SType): type is SCollType {
  return (
    type.code >= descriptors.coll.simpleCollTypeCode &&
    type.code <= descriptors.coll.nestedCollTypeCode + MAX_PRIMITIVE_TYPE_CODE
  );
}

export function isTuple(type: SType): type is STupleType {
  return (
    type.code >= descriptors.tuple.pairOneTypeCode &&
    type.code <= descriptors.tuple.genericTupleTypeCode
  );
}

/**
 * Checks if two types are the same, including nested ones. Rendered names of nested types
 * can't be compared instead, because type variables carry arbitrary names.
 */
export function isSameType(a: SType, b: SType): boolean {
  if (a.code !== b.code) return false;
  if (isColl(a) && isColl(b)) return isSameType(a.elementsType, b.elementsType);
  if (a.code === descriptors.option.code) {
    return isSameType((a as SOptionType).elementsType, (b as SOptionType).elementsType);
  }
  if (isTuple(a) && isTuple(b)) {
    const items = b.elementsType;
    return (
      a.elementsType.length === items.length &&
      a.elementsType.every((item, i) => isSameType(item, items[i]))
    );
  }
  if (a.code === descriptors.func.code) {
    const fa = a as SFuncType;
    const fb = b as SFuncType;
    return (
      fa.domain.length === fb.domain.length &&
      fa.domain.every((d, i) => isSameType(d, fb.domain[i])) &&
      isSameType(fa.range, fb.range) &&
      fa.tpeParams.length === fb.tpeParams.length &&
      fa.tpeParams.every((p, i) => p.name === fb.tpeParams[i].name)
    );
  }

  return a.toString() === b.toString();
}

export function getPrimitiveType(typeCode: number) {
  switch (typeCode) {
    case descriptors.bool.code:
      return descriptors.bool;
    case descriptors.byte.code:
      return descriptors.byte;
    case descriptors.short.code:
      return descriptors.short;
    case descriptors.int.code:
      return descriptors.int;
    case descriptors.long.code:
      return descriptors.long;
    case descriptors.bigInt.code:
      return descriptors.bigInt;
    case descriptors.groupElement.code:
      return descriptors.groupElement;
    case descriptors.sigmaProp.code:
      return descriptors.sigmaProp;
    case descriptors.unsignedBigInt.code:
      return descriptors.unsignedBigInt;
    default:
      throw new Error(
        `The type code '0x${typeCode.toString(16)}' is not a valid primitive type code.`
      );
  }
}
