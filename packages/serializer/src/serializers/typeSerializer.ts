import { assert, first, last } from "@fleet-sdk/common";
import type { SigmaByteReader, SigmaByteWriter } from "../coders";
import {
  SCollType,
  SFuncType,
  SOptionType,
  STupleType,
  type SType,
  STypeVarType,
  isColl,
  isTuple
} from "../types";
import {
  PRIMITIVE_TYPE_RANGE,
  constructorCode,
  descriptors,
  getPrimitiveType
} from "../types/descriptors";

const MAX_TYPE_DEPTH = 8;

// JDK `new String(_, UTF_8)` keeps a leading U+FEFF; a default TextDecoder drops it.
const typeVarNameDecoder = new TextDecoder("utf-8", { ignoreBOM: true });
const strictTypeVarNameDecoder = new TextDecoder("utf-8", { ignoreBOM: true, fatal: true });
const malformedTypeVars = new WeakSet<STypeVarType>();

/** True when the name was read from bytes that are not well-formed UTF-8. */
export function hasMalformedName(type: STypeVarType): boolean {
  return malformedTypeVars.has(type);
}

function readTypeVar(r: SigmaByteReader): STypeVarType {
  const bytes = r.readBytes(r.readByte());
  try {
    return new STypeVarType(strictTypeVarNameDecoder.decode(bytes));
  } catch {
    const type = new STypeVarType(typeVarNameDecoder.decode(bytes));
    malformedTypeVars.add(type);
    return type;
  }
}

function isV3TypeCode(byte: number): boolean {
  if (byte === descriptors.func.code) return true;

  return (
    byte < descriptors.tuple.genericTupleTypeCode &&
    byte % PRIMITIVE_TYPE_RANGE === descriptors.unsignedBigInt.code
  );
}

/**
 * Internal recursive type decoder. Not re-exported from the package index.
 * @param v3Types `false` mirrors sized ErgoTrees below v3, where the JVM degrades on `SUnsignedBigInt` or `SFunc` (rules 1017 and 1018).
 */
export function deserializeType(
  r: SigmaByteReader,
  depth: number,
  firstByte?: number,
  v3Types = true
): SType {
  if (depth > MAX_TYPE_DEPTH) {
    throw new Error(`Parsing error: nested type depth exceeds maximum ${MAX_TYPE_DEPTH}.`);
  }

  const byte = firstByte ?? r.readByte();
  assert(byte > 0, `Parsing Error: Unexpected type code '0x${byte.toString(16)}'`);
  assert(v3Types || !isV3TypeCode(byte), "Parsing error: type requires ErgoTree v3.");

  const readNested = () => deserializeType(r, depth + 1, undefined, v3Types);

  if (byte < descriptors.tuple.genericTupleTypeCode) {
    const ctorCode = Math.floor(byte / PRIMITIVE_TYPE_RANGE);
    const embdCode = Math.floor(byte % PRIMITIVE_TYPE_RANGE);

    // The JVM checks the primitive code before it reads any nested type.
    const primitive = embdCode === 0 ? undefined : getPrimitiveType(embdCode);
    const readInner = () => primitive ?? readNested();

    switch (ctorCode) {
      case constructorCode.embeddable: {
        return getPrimitiveType(embdCode);
      }
      case constructorCode.simpleColl: {
        return new SCollType(readInner());
      }
      case constructorCode.nestedColl: {
        return new SCollType(new SCollType(readInner()));
      }
      case constructorCode.option: {
        return new SOptionType(readInner());
      }
      case constructorCode.optionCollection: {
        return new SOptionType(new SCollType(readInner()));
      }
      case constructorCode.pairOne: {
        // Pair of types, where the first may be primitive (`(_, Int)`)
        const internal = [readInner(), readNested()];

        return new STupleType(internal);
      }
      case constructorCode.pairTwo: {
        const internal = primitive
          ? [readNested(), primitive] // Pair of types where second is primitive (`(Int, _)`)
          : [readNested(), readNested(), readNested()]; // Triple of types

        return new STupleType(internal);
      }
      case constructorCode.symmetricPair: {
        const internal = primitive
          ? [primitive, primitive] // Symmetric pair of primitive types (`(Int, Int)`, `(Byte,Byte)`, etc.)
          : [readNested(), readNested(), readNested(), readNested()]; // Quadruple of types

        return new STupleType(internal);
      }
    }
  }

  switch (byte) {
    case descriptors.tuple.genericTupleTypeCode: {
      // SigmaState only enforces the minimum of 2 items when writing
      return new STupleType(r.readU8PrefixedArray(readNested));
    }
    case descriptors.unit.code:
      return descriptors.unit;
    case descriptors.box.code:
      return descriptors.box;
    case descriptors.avlTree.code:
      return descriptors.avlTree;
    case descriptors.any.code:
      return descriptors.any;
    case descriptors.context.code:
      return descriptors.context;
    case descriptors.string.code:
      return descriptors.string;
    case descriptors.typeVar.code:
      return readTypeVar(r);
    case descriptors.header.code:
      return descriptors.header;
    case descriptors.preHeader.code:
      return descriptors.preHeader;
    case descriptors.global.code:
      return descriptors.global;
    case descriptors.func.code: {
      // domain count (u8), domain types, range type, type params count (u8),
      // type params (each one a full STypeVar, including its type code)
      const domain = r.readU8PrefixedArray(readNested);
      const range = readNested();
      const tpeParams = r.readU8PrefixedArray(() => {
        const param = readNested();
        assert(param instanceof STypeVarType, "Parsing Error: SFunc type params must be STypeVar");

        return param;
      });

      return new SFuncType(domain, range, tpeParams);
    }
  }

  throw new Error(`Parsing Error: Unexpected type code '0x${byte.toString(16)}'`);
}

export const typeSerializer = {
  serialize(type: SType, writer: SigmaByteWriter) {
    if (type.embeddable) {
      writer.write(type.code);
    } else if (type.code === descriptors.unit.code) {
      writer.write(type.code);
    } else if (type.code === descriptors.box.code) {
      writer.write(type.code);
    } else if (type.code === descriptors.avlTree.code) {
      writer.write(type.code);
    } else if (isColl(type)) {
      if (type.elementsType.embeddable) {
        writer.write(descriptors.coll.simpleCollTypeCode + type.elementsType.code);
      } else if (isColl(type.elementsType)) {
        const nestedColl = type.elementsType;
        if (nestedColl.elementsType.embeddable) {
          writer.write(descriptors.coll.nestedCollTypeCode + nestedColl.elementsType.code);
        } else {
          writer.write(descriptors.coll.simpleCollTypeCode);
          this.serialize(nestedColl, writer);
        }
      } else {
        writer.write(descriptors.coll.simpleCollTypeCode);
        this.serialize(type.elementsType, writer);
      }
    } else if (isTuple(type)) {
      switch (type.elementsType.length) {
        case 2: {
          const left = first(type.elementsType);
          const right = last(type.elementsType);

          if (left.embeddable) {
            if (left.code === right.code) {
              // Symmetric pair of primitive types (`(Int, Int)`, `(Byte,Byte)`, etc.)
              writer.write(descriptors.tuple.symmetricPairTypeCode + left.code);
            } else {
              // Pair of types where first is primitive (`(_, Int)`)
              writer.write(descriptors.tuple.pairOneTypeCode + left.code);
              this.serialize(right, writer);
            }
          } else if (right.embeddable) {
            // Pair of types where second is primitive (`(Int, _)`)
            writer.write(descriptors.tuple.pairTwoTypeCode + right.code);
            this.serialize(left, writer);
          } else {
            // Pair of non-primitive types (`((Int, Byte), (Boolean,Box))`, etc.)
            writer.write(descriptors.tuple.pairOneTypeCode);
            this.serialize(left, writer);
            this.serialize(right, writer);
          }

          return;
        }
        case 3:
          writer.write(descriptors.tuple.tripleTypeCode);
          break;
        case 4:
          writer.write(descriptors.tuple.quadrupleTypeCode);
          break;
        default: {
          const len = type.elementsType.length;
          assert(len >= 2 && len <= 255, "Invalid type: tuples must have between 2 and 255 items.");

          // Generic tuple (length is UByte per TypeSerializer.scala)
          writer.write(descriptors.tuple.genericTupleTypeCode);
          writer.write(len);
        }
      }

      for (let i = 0; i < type.elementsType.length; i++) {
        this.serialize(type.elementsType[i], writer);
      }
    } else {
      throw new Error("Serialization error: type not implemented.");
    }
  },

  deserialize(r: SigmaByteReader, firstByte?: number): SType {
    return deserializeType(r, 0, firstByte);
  }
};
