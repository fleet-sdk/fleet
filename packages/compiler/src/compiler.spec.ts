import { ErgoAddress, Network } from "@fleet-sdk/core";
import { hex } from "@fleet-sdk/crypto";
import { SInt } from "@fleet-sdk/serializer";
import { type HexString, Value, Value$ } from "sigmastate-js/main";
import { describe, expect, it, test } from "vitest";
import {
  type CompilerOptions,
  compile,
  compilerDefaults,
  parseNamedConstantsMap
} from "./compiler";

const compilerTestVectors: {
  name: string;
  script: string;
  tree: string;
  template: string;
  options: CompilerOptions;
}[] = [
  {
    name: "v0 - Segregated constants",
    script: "sigmaProp(HEIGHT > 100 && HEIGHT < 200)",
    tree: "100204c801049003d1ed91a373008fa37301",
    template: "d1ed91a373008fa37301",
    options: { version: 0, segregateConstants: true, includeSize: false }
  },
  {
    name: "v0 - Segregated constants",
    script: "sigmaProp(HEIGHT > 100)",
    tree: "100104c801d191a37300",
    template: "d191a37300",
    options: { version: 0, segregateConstants: true, includeSize: false }
  },
  {
    name: "v0 - Embedded constants",
    script: "sigmaProp(HEIGHT > 100)",
    tree: "00d191a304c801",
    template: "d191a304c801",
    options: { version: 0, segregateConstants: false, includeSize: false }
  },
  {
    name: "v0 - Tree size included",
    script: "sigmaProp(HEIGHT > 100)",
    tree: "0806d191a304c801",
    template: "d191a304c801",
    options: { version: 0, segregateConstants: false, includeSize: true }
  },
  {
    name: "v0 - Tree size included and constant segregated",
    script: "sigmaProp(HEIGHT > 100)",
    tree: "18090104c801d191a37300",
    template: "d191a37300",
    options: { version: 0, segregateConstants: true, includeSize: true }
  },
  {
    name: "v0 - Named constants",
    script: "sigmaProp(HEIGHT > deadline)",
    tree: "100104c801d191a37300",
    template: "d191a37300",
    options: {
      version: 0,
      segregateConstants: true,
      includeSize: false,
      map: { deadline: SInt(100) }
    }
  },
  {
    name: "v1 - Segregated constants",
    script: "sigmaProp(HEIGHT > 100)",
    tree: "19090104c801d191a37300",
    template: "d191a37300",
    options: { version: 1, segregateConstants: true }
  },
  {
    name: "v1 - Embedded constants",
    script: "sigmaProp(HEIGHT > 100)",
    tree: "0906d191a304c801",
    template: "d191a304c801",
    options: { version: 1, segregateConstants: false }
  },
  {
    name: "v1 - Named constants",
    script: "sigmaProp(HEIGHT > deadline)",
    tree: "19090104c801d191a37300",
    template: "d191a37300",
    options: {
      version: 1,
      segregateConstants: true,
      map: { deadline: SInt(100) }
    }
  }
];

describe("ErgoScript Compiler", () => {
  test.each(compilerTestVectors)("Script compilation: $name", (tv) => {
    const tree = compile(tv.script, tv.options);

    expect(tree.toHex()).to.be.equal(tv.tree);
    expect(hex.encode(tree.template)).to.be.equal(tv.template);
    expect(hex.encode(tree.template)).to.be.equal(tv.template);

    expect(tree.hasSegregatedConstants).to.be.equal(tv.options.segregateConstants);
    expect(tree.version).to.be.equal(tv.options.version);

    if (tv.options.version === 1) {
      expect(tree.hasSize).to.be.true;
    } else if (tv.options.version === 0) {
      expect(tree.hasSize).to.be.equal(tv.options.includeSize);
    }

    if (tv.options.segregateConstants) {
      expect(tree.constants).not.to.be.empty;
    } else {
      expect(tree.constants).to.be.empty;
    }
  });

  const testnetScript = 'PK("3WzH5yEJongYHmBJnoMs3zeK3t3fouMi3pigKdEURWcD61pU6Eve")';
  const mainnetScript = 'PK("9f3iPJTiciBYA6DnTeGy98CvrwyEhiP7wNrhDrQ1QeKPRhTmaqQ")';

  it("Should compile for testnet", () => {
    expect(() => compile(testnetScript, { network: "testnet" })).not.to.throw();
  });

  it("should override network from compiler options", () => {
    const testnetTree = compile(testnetScript, { network: "testnet" });
    expect(ErgoAddress.decode(testnetTree.encode()).network).to.be.equal(Network.Testnet);

    const mainnetTree = compile(mainnetScript, { network: "mainnet" });
    expect(ErgoAddress.decode(mainnetTree.encode()).network).to.be.equal(Network.Mainnet);
  });

  it("Should compile for mainnet", () => {
    // should default to mainnet
    expect(() => compile(mainnetScript)).not.to.throw();
    // explicitly set mainnet
    expect(() => compile(mainnetScript, { network: "mainnet" })).not.to.throw();
  });

  it("Should accept Network enum values and undefined for network option", () => {
    const mainnetTree = compile(mainnetScript, { network: Network.Mainnet });
    expect(ErgoAddress.decode(mainnetTree.encode()).network).to.be.equal(Network.Mainnet);

    const testnetTree = compile(testnetScript, { network: Network.Testnet });
    expect(ErgoAddress.decode(testnetTree.encode()).network).to.be.equal(Network.Testnet);

    const defaultTree = compile(mainnetScript, { network: undefined });
    expect(ErgoAddress.decode(defaultTree.encode()).network).to.be.equal(Network.Mainnet);
  });

  it.each(["mainet", "", "MAINNET", 99])("Should throw for invalid network (%s)", (network) => {
    expect(() => {
      compile(mainnetScript, { network } as unknown as CompilerOptions);
    }).to.throw(`Invalid network: '${String(network)}'.`);
  });

  it("Should use default if no compiler options is set", () => {
    const { version, segregateConstants } = compilerDefaults;

    const tree = compile("sigmaProp(HEIGHT > 100)");
    expect(tree.toHex()).to.be.equal("19090104c801d191a37300");
    expect(tree.hasSegregatedConstants).to.be.equal(segregateConstants);
    expect(tree.version).to.be.equal(version);
    expect(tree.hasSize).to.be.equal(
      version > 0 || (version === 0 && compilerDefaults.includeSize)
    );
  });

  it.each([
    { version: 1, hex: "19090104c801d191a37300" },
    { version: 2, hex: "1a090104c801d191a37300" },
    { version: 3, hex: "1b090104c801d191a37300" }
  ] as const)("Should compile to ErgoTree v$version", ({ version, hex }) => {
    const tree = compile("sigmaProp(HEIGHT > 100)", { version });

    expect(tree.version).to.be.equal(version);
    expect(tree.hasSize).to.be.true;
    expect(tree.hasSegregatedConstants).to.be.true;
    expect(tree.toHex()).to.be.equal(hex);
  });

  it("Should compile v3-only features only when targeting ErgoTree v3", () => {
    const script = `sigmaProp(unsignedBigInt("5") > unsignedBigInt("3"))`;

    expect(compile(script, { version: 3 }).version).to.be.equal(3);
    expect(() => compile(script, { version: 2 })).to.throw();
  });

  it.each([-1, 1.5, 4, 7, 8, 10, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    "Should throw if version is unsupported (%s)",
    (version) => {
      expect(() => {
        compile("sigmaProp(HEIGHT > 100)", { version } as unknown as CompilerOptions);
      }).to.throw(`Unsupported version: expected an integer from 0 to 3, got ${version}.`);
    }
  );
});

describe("Compiler constants map parsing", () => {
  it("Should convert types if needed", () => {
    const parsedMap = parseNamedConstantsMap({
      fleetConst: SInt(1),
      sigmaConst: Value$.ofByte(1),
      hex: "0e0102" // SConstant(SColl(SByte, [0x2]))
    });

    expect(parsedMap.fleetConst).to.be.instanceOf(Value);
    expect(parsedMap.fleetConst.data).to.be.equal(1);
    expect(parsedMap.fleetConst.tpe.name).to.be.equal("Int");

    expect(parsedMap.sigmaConst).to.be.instanceOf(Value);
    expect(parsedMap.sigmaConst.data).to.be.equal(1);
    expect(parsedMap.sigmaConst.tpe.name).to.be.equal("Byte");

    expect(parsedMap.hex).to.be.instanceOf(Value);
    expect(parsedMap.hex.data).to.be.deep.equal([0x2]);
    expect(parsedMap.hex.tpe.name).to.be.equal("Coll[Byte]");
  });

  it("Should not mutate input object", () => {
    const originalMap = { test: SInt(100) };
    const parsedMap = parseNamedConstantsMap(originalMap);

    expect(originalMap).not.to.be.equal(parsedMap);
    expect(originalMap.test).to.be.deep.equal(SInt(100));
  });

  it("Should throw is an invalid hex string is passed", () => {
    expect(() => parseNamedConstantsMap({ invalidHex: "non-hex string" })).to.throw(
      "'non-hex string' is not a valid hex string."
    );
  });

  it("Should throw is unsupported type is passed", () => {
    expect(() => parseNamedConstantsMap({ invalidHex: 23 as unknown as HexString })).to.throw(
      "Unsupported constant object mapping."
    );
  });
});
