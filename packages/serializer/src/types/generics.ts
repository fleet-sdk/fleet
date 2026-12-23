import { hex } from "@fleet-sdk/crypto";
import { SGenericType, SType } from "./base";
import { descriptors } from "./descriptors";

export class SCollType<T extends SType = SType> extends SGenericType<T> {
  get code(): number {
    return descriptors.coll.code;
  }

  override coerce<I, O>(elements: I[]): O[] | Uint8Array {
    if (this.elementsType.code === descriptors.byte.code && !(elements instanceof Uint8Array)) {
      return typeof elements === "string"
        ? hex.decode(elements)
        : Uint8Array.from(elements as ArrayLike<number>);
    }

    return elements.map((el) => this.elementsType.coerce(el)) as O[];
  }

  toString(): string {
    return `SColl[${this.elementsType.toString()}]`;
  }
}

export class STupleType<T extends SType[] = SType[]> extends SGenericType<T> {
  get code(): number {
    return descriptors.tuple.code;
  }

  override coerce<I, O>(elements: I[]): O[] {
    const output = new Array(elements.length);
    for (let i = 0; i < elements.length; i++) {
      output[i] = this.elementsType[i].coerce(elements[i]);
    }

    return output;
  }

  toString(): string {
    return `(${this.elementsType.map((el) => el.toString()).join(", ")})`;
  }
}

export class SOptionType<T extends SType = SType> extends SGenericType<T> {
  get code(): number {
    return descriptors.option.code;
  }

  toString(): string {
    return `SOption[${this.elementsType.toString()}]`;
  }
}

export class STypeVarType extends SType {
  readonly #name: string;

  constructor(name: string) {
    super();
    this.#name = name;
  }

  get code(): typeof descriptors.typeVar.code {
    return descriptors.typeVar.code;
  }

  get embeddable(): boolean {
    return false;
  }

  get name(): string {
    return this.#name;
  }

  toString(): string {
    return this.#name;
  }
}

export class SFuncType extends SType {
  readonly #domain: SType[];
  readonly #range: SType;
  readonly #tpeParams: STypeVarType[];

  constructor(domain: SType[], range: SType, tpeParams: STypeVarType[] = []) {
    super();
    this.#domain = domain;
    this.#range = range;
    this.#tpeParams = tpeParams;
  }

  get code(): typeof descriptors.func.code {
    return descriptors.func.code;
  }

  get embeddable(): boolean {
    return false;
  }

  get domain(): SType[] {
    return this.#domain;
  }

  get range(): SType {
    return this.#range;
  }

  get tpeParams(): STypeVarType[] {
    return this.#tpeParams;
  }

  toString(): string {
    return `(${this.#domain.map((t) => t.toString()).join(", ")}) => ${this.#range.toString()}`;
  }
}
