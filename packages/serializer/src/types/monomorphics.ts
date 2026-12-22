import type { Box } from "@fleet-sdk/common";
import type { AvlTreeData } from "../serializers/avlTreeSerializer";
import type { SConstant } from "../sigmaConstant";
import { SMonomorphicType } from "./base";

export class SUnitType extends SMonomorphicType<undefined> {
  get code(): 0x62 {
    return 0x62;
  }

  toString(): string {
    return "SUnit";
  }
}

export class SBoxType extends SMonomorphicType<SConstant<Box<bigint>>> {
  get code(): 0x63 {
    return 0x63;
  }

  toString(): string {
    return "SBox";
  }
}

export class SAvlTreeType extends SMonomorphicType<AvlTreeData> {
  get code(): 0x64 {
    return 0x64;
  }

  toString(): string {
    return "SAvlTree";
  }
}

export class SAnyType extends SMonomorphicType<unknown> {
  get code(): 0x61 {
    return 0x61;
  }

  toString(): string {
    return "SAny";
  }
}

export class SContextType extends SMonomorphicType<unknown> {
  get code(): 0x65 {
    return 0x65;
  }

  toString(): string {
    return "SContext";
  }
}

export class SStringType extends SMonomorphicType<unknown> {
  get code(): 0x66 {
    return 0x66;
  }

  toString(): string {
    return "SString";
  }
}

export class SHeaderType extends SMonomorphicType<unknown> {
  get code(): 0x68 {
    return 0x68;
  }

  toString(): string {
    return "SHeader";
  }
}

export class SPreHeaderType extends SMonomorphicType<unknown> {
  get code(): 0x69 {
    return 0x69;
  }

  toString(): string {
    return "SPreHeader";
  }
}

export class SGlobalType extends SMonomorphicType<unknown> {
  get code(): 0x6a {
    return 0x6a;
  }

  toString(): string {
    return "SGlobal";
  }
}
