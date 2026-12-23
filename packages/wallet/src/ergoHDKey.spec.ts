import { first } from "@fleet-sdk/common";
import { base58check, hex } from "@fleet-sdk/crypto";
import { mnemonicToSeedSync } from "@scure/bip39";
import SigmaRust from "ergo-lib-wasm-nodejs";
import { describe, expect, it, test } from "vitest";
import { keyAddressesTestVectors } from "./_test-vectors/keyVectors";
import { ERGO_CHANGE_PATH, ErgoHDKey } from "./ergoHDKey";
import { generateMnemonic } from "./mnemonic";

describe("Instantiation", () => {
  it("Should create from mnemonic and auto derive to ergo's default change path by default", async () => {
    const mnemonic = generateMnemonic();
    const key = await ErgoHDKey.fromMnemonic(mnemonic);
    expect(key.publicKey).not.to.be.empty;
    expect(key.privateKey).not.to.be.empty;
    expect(key.chainCode).not.to.be.empty;
    expect(key.index).to.be.equal(0);
    expect(key.depth).to.be.equal(4, "should automatically derive Ergo path.");

    const syncKey = ErgoHDKey.fromMnemonicSync(mnemonic);
    expect(key).to.be.deep.equal(syncKey);
  });

  it("Should create from master seed and derive to ergo's default change path by default", () => {
    const seed = mnemonicToSeedSync(generateMnemonic());
    const key = ErgoHDKey.fromMasterSeed(seed);

    expect(key.publicKey).not.to.be.empty;
    expect(key.privateKey).not.to.be.empty;
    expect(key.chainCode).not.to.be.empty;
    expect(key.index).to.be.equal(0);
    expect(key.depth).to.be.equal(4, "should automatically derive Ergo path.");
    expect(first(key.address.getPublicKeys())).to.be.deep.equal(key.publicKey);
  });

  it("Should result in the same key from seed and from equivalent mnemonic", () => {
    const mnemonic = generateMnemonic();
    const seed = mnemonicToSeedSync(mnemonic);
    const keyFromSeed = ErgoHDKey.fromMasterSeed(seed);
    const keyFromMnemonic = ErgoHDKey.fromMnemonicSync(mnemonic);

    expect(keyFromSeed.publicKey).to.be.deep.equal(keyFromMnemonic.publicKey);
    expect(keyFromSeed.privateKey).to.be.deep.equal(keyFromMnemonic.privateKey);
    expect(keyFromSeed.chainCode).to.be.deep.equal(keyFromMnemonic.chainCode);
    expect(keyFromSeed.index).to.be.equal(keyFromMnemonic.index);
    expect(keyFromSeed.depth).to.be.equal(keyFromMnemonic.depth);
  });

  it("Should wipe private data", () => {
    const key = ErgoHDKey.fromMnemonicSync(generateMnemonic());
    expect(key.privateKey).not.to.be.empty;

    key.wipePrivateData();
    expect(key.privateKey).to.be.undefined;
  });

  test("Utility checks", () => {
    const fullKey = ErgoHDKey.fromMnemonicSync(generateMnemonic());
    expect(fullKey.hasPrivateKey()).to.be.true;
    expect(fullKey.isNeutered()).to.be.false;
    expect(fullKey.isExtended()).to.be.true;

    const neuteredKey = fullKey.wipePrivateData();
    expect(neuteredKey.hasPrivateKey()).to.be.false;
    expect(neuteredKey.isNeutered()).to.be.true;
    expect(neuteredKey.isExtended()).to.be.true;

    const simplePk = new ErgoHDKey({ publicKey: fullKey.publicKey });
    expect(simplePk.hasPrivateKey()).to.be.false;
    expect(simplePk.isNeutered()).to.be.true;
    expect(simplePk.isExtended()).to.be.false;
  });
});

describe("Extended keys", () => {
  it("Should create and restore from public encoded extended key", async () => {
    const mnemonic = generateMnemonic();
    const key = await ErgoHDKey.fromMnemonic(mnemonic);

    expect(key.privateKey).not.to.be.undefined;
    expect(key.publicKey).not.to.be.undefined;
    expect(key.chainCode).not.to.be.undefined;

    const recreatedKeyFromPk = ErgoHDKey.fromExtendedKey(key.extendedPublicKey);

    expect(recreatedKeyFromPk.privateKey).to.be.undefined;
    expect(recreatedKeyFromPk.publicKey).to.be.deep.equal(key.publicKey);
    expect(recreatedKeyFromPk.chainCode).to.be.deep.equal(key.chainCode);
  });

  it("Should create from extended public key encoded as hex string", () => {
    const xpk =
      "0488b21e000000000000000000412bc02c85a3499d85f985ee6068c23f2345eb1c8b3fc34309df13b6a5ac56e803cf03e43683a9b7965603a5cc222bd31fa269d12527cda358965716c794c82253";

    const key = ErgoHDKey.fromExtendedKey(xpk).deriveChild(0);
    expect(key.address.encode()).to.be.equal("9gfJXuRPGwocBsVvKc6GPp294Y3i24v3rd5GP6UXQiV1bjChoDB");
  });

  it("Should create and restore from private encoded extended key", async () => {
    const mnemonic = generateMnemonic();
    const key = await ErgoHDKey.fromMnemonic(mnemonic);

    expect(key.privateKey).not.to.be.undefined;
    expect(key.publicKey).not.to.be.undefined;
    expect(key.chainCode).not.to.be.undefined;

    const recreatedKeyFromPk = ErgoHDKey.fromExtendedKey(key.extendedPrivateKey);

    expect(recreatedKeyFromPk.privateKey).to.deep.equal(key.privateKey);
    expect(recreatedKeyFromPk.publicKey).to.be.deep.equal(key.publicKey);
    expect(recreatedKeyFromPk.chainCode).to.be.deep.equal(key.chainCode);
  });

  it("Should create and restore from extended key options method", async () => {
    const mnemonic = generateMnemonic();
    const key = await ErgoHDKey.fromMnemonic(mnemonic);

    expect(key.privateKey).not.to.be.undefined;
    expect(key.publicKey).not.to.be.undefined;
    expect(key.chainCode).not.to.be.undefined;

    const fullyRecreatedKey = ErgoHDKey.fromExtendedKey({
      depth: key.depth,
      index: key.index,
      privateKey: key.privateKey as Uint8Array,
      chainCode: key.chainCode as Uint8Array
    });
    expect(fullyRecreatedKey.depth).to.be.equal(key.depth);
    expect(fullyRecreatedKey.index).to.be.equal(key.index);
    expect(fullyRecreatedKey.privateKey).to.deep.equal(key.privateKey);
    expect(fullyRecreatedKey.publicKey).to.be.deep.equal(key.publicKey);
    expect(fullyRecreatedKey.chainCode).to.be.deep.equal(key.chainCode);

    const recreatedFromPrivateKey = new ErgoHDKey({
      privateKey: key.privateKey as Uint8Array
    });
    expect(recreatedFromPrivateKey.depth).to.be.equal(0);
    expect(recreatedFromPrivateKey.index).to.be.equal(0);
    expect(recreatedFromPrivateKey.privateKey).to.deep.equal(key.privateKey);
    expect(recreatedFromPrivateKey.publicKey).to.be.deep.equal(key.publicKey);
    expect(recreatedFromPrivateKey.chainCode).to.be.undefined;

    const recreatedFromPublicKey = new ErgoHDKey({ publicKey: key.publicKey });
    expect(recreatedFromPublicKey.depth).to.be.equal(0);
    expect(recreatedFromPublicKey.index).to.be.equal(0);
    expect(recreatedFromPublicKey.privateKey).to.be.undefined;
    expect(recreatedFromPublicKey.publicKey).to.be.deep.equal(key.publicKey);
    expect(recreatedFromPublicKey.chainCode).to.be.undefined;
  });

  it("Should create from encoded private extended key", async () => {
    const encodedXPriv = base58check.encode(
      hex.decode(
        "0488ade4000000000000000000824d14ff80e181dc9038efd121c4e97b090ab52064f1bf3cd53a7625ecfd7f0800a8738fe8def3a4c50c25dcbd10177679c3e5aef0d42e2aea3e59b9b79f8d21f7"
      )
    );

    const key = ErgoHDKey.fromExtendedKey(encodedXPriv).derive("m/44'/429'/0'/0").deriveChild(0);
    expect(key.address.encode()).to.be.equal("9i13CmR9JpR2F6S81kokfApsWEpZsfoTPw7gRCjhX433VEsfBqq");
  });
});

describe("Key derivation", () => {
  it("Should derive and encode the correct addresses from mnemonic", async () => {
    for (const tv of keyAddressesTestVectors) {
      const key = await ErgoHDKey.fromMnemonic(tv.mnemonic);

      for (let i = 0; i < tv.addresses.length; i++) {
        expect(key.deriveChild(i).address.encode()).to.be.equal(tv.addresses[i]);
      }
    }
  });

  it("Should not auto derive to default Ergo path if path == ''", async () => {
    for (const tv of keyAddressesTestVectors) {
      let key = await ErgoHDKey.fromMnemonic(tv.mnemonic, { path: "" });
      expect(key.depth).to.be.equal(0);
      expect(key.index).to.be.equal(0);

      key = key.derive(ERGO_CHANGE_PATH);
      expect(key.depth).to.be.equal(4);
      expect(key.index).to.be.equal(0);

      for (let i = 0; i < keyAddressesTestVectors.length; i++) {
        expect(key.deriveChild(i).address.encode()).to.be.equal(tv.addresses[i]);
      }
    }
  });

  it("Should be on pair with sigma-rust with no passphrase", () => {
    const mnemonic = generateMnemonic();

    const fleetKey = ErgoHDKey.fromMnemonicSync(mnemonic);
    const wasmKey = SigmaRust.ExtSecretKey.derive_master(mnemonicToSeedSync(mnemonic)).derive(
      SigmaRust.DerivationPath.from_string(ERGO_CHANGE_PATH)
    );

    expect(fleetKey.publicKey).to.be.deep.equal(wasmKey.public_key().pub_key_bytes());
    expect(fleetKey.privateKey).to.be.deep.equal(wasmKey.secret_key_bytes());

    for (let i = 0; i < 100; i++) {
      const fleetChild = fleetKey.deriveChild(i);
      const wasmChild = wasmKey.child(i.toString());

      expect(fleetChild.publicKey).to.be.deep.equal(wasmChild.public_key().pub_key_bytes());
      expect(fleetChild.privateKey).to.be.deep.equal(wasmChild.secret_key_bytes());
    }
  });

  it("Should be on pair with sigma-rust with passphrase", () => {
    const mnemonic = generateMnemonic();
    const passphrase = "test passphrase";

    const fleetKey = ErgoHDKey.fromMnemonicSync(mnemonic, { passphrase });
    const wasmKey = SigmaRust.ExtSecretKey.derive_master(
      SigmaRust.Mnemonic.to_seed(mnemonic, passphrase)
    ).derive(SigmaRust.DerivationPath.from_string(ERGO_CHANGE_PATH));

    expect(fleetKey.publicKey).to.be.deep.equal(wasmKey.public_key().pub_key_bytes());
    expect(fleetKey.privateKey).to.be.deep.equal(wasmKey.secret_key_bytes());

    for (let i = 0; i < 100; i++) {
      const fleetChild = fleetKey.deriveChild(i);
      const wasmChild = wasmKey.child(i.toString());

      expect(fleetChild.publicKey).to.be.deep.equal(wasmChild.public_key().pub_key_bytes());
      expect(fleetChild.privateKey).to.be.deep.equal(wasmChild.secret_key_bytes());
    }
  });
});

it("owns key and chain-code buffers", () => {
  const secret = Uint8Array.from({ length: 32 }, (_, i) => i + 1);
  const chainCode = new Uint8Array(32).fill(7);
  const key = new ErgoHDKey({ privateKey: secret, chainCode });
  const address = key.address.encode();
  const pub = key.publicKey;
  key.publicKey.fill(0);
  key.chainCode?.fill(0);
  key.privateKey?.fill(0);
  expect(key.publicKey).toEqual(pub);
  expect(key.address.encode()).toBe(address);
  expect(key.privateKey).toEqual(secret);
  expect(key.chainCode).toEqual(chainCode);
  key.wipePrivateData();
  expect(key.hasPrivateKey()).toBe(false);
  expect(secret[0]).toBe(1);
});

it("round-trips both testnet key versions and preserves child versions", () => {
  const key = ErgoHDKey.fromMasterSeed(new Uint8Array(32).fill(7), "");
  for (const [encoded, version] of [
    [key.extendedPublicKey, 0x043587cf],
    [key.extendedPrivateKey, 0x04358394]
  ] as const) {
    const bytes = base58check.decode(encoded);
    new DataView(bytes.buffer, bytes.byteOffset).setUint32(0, version);
    const testnet = base58check.encode(bytes);
    for (const input of [testnet, hex.encode(bytes)]) {
      const imported = ErgoHDKey.fromExtendedKey(input);
      expect(imported.publicKey).toEqual(key.publicKey);
      expect(
        imported.hasPrivateKey() ? imported.extendedPrivateKey : imported.extendedPublicKey
      ).toBe(testnet);
      expect(imported.deriveChild(0).extendedPublicKey.startsWith("tpub")).toBe(true);
      expect(imported.derive("m/0").extendedPublicKey.startsWith("tpub")).toBe(true);
      if (imported.hasPrivateKey()) {
        expect(imported.deriveChild(0).extendedPrivateKey.startsWith("tprv")).toBe(true);
      }
    }
  }
});

it("rejects extended keys with invalid decoded byte length", () => {
  expect(() => ErgoHDKey.fromExtendedKey("deadbeef")).toThrow(
    new RangeError("Invalid extended key length.")
  );
  expect(() => ErgoHDKey.fromExtendedKey(base58check.encode(new Uint8Array(10)))).toThrow(
    new RangeError("Invalid extended key length.")
  );
});
