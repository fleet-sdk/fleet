import { HDKey } from "@scure/bip32";
import { afterEach, expect, it, vi } from "vitest";
import { ErgoHDKey } from "./ergoHDKey";
import { generateProof } from "./prover/prover";

afterEach(() => vi.restoreAllMocks());

it("disposes each factory key after copying it, including all path intermediates", () => {
  const master = vi.spyOn(HDKey, "fromMasterSeed");
  const imported = vi.spyOn(HDKey, "fromExtendedKey");
  const children = vi.spyOn(HDKey.prototype, "deriveChild");
  const wipe = vi.spyOn(HDKey.prototype, "wipePrivateData");
  const key = ErgoHDKey.fromMasterSeed(new Uint8Array(32).fill(3), "m/0/1");
  const child = key.deriveChild(2);
  const derived = child.derive("m/3/4");
  const restored = ErgoHDKey.fromExtendedKey(derived.extendedPrivateKey);
  expect(restored.extendedPrivateKey).toBe(derived.extendedPrivateKey);
  for (const temporary of [
    ...master.mock.results,
    ...children.mock.results,
    ...imported.mock.results
  ]) {
    expect(wipe.mock.contexts).toContain(temporary.value);
    expect(temporary.value.privateKey).toBeNull();
  }
  for (const result of [key, child, derived, restored]) expect(result.hasPrivateKey()).toBe(true);
});

it("keeps borrowed parents live on root aliases and cleans up after failed derivation", () => {
  const seed = new Uint8Array(32).fill(5);
  const external = HDKey.fromMasterSeed(seed);
  const key = new ErgoHDKey(external);
  const alias = key.derive("M'");
  alias.wipePrivateData();
  expect(key.extendedPrivateKey).toBe(external.privateExtendedKey);
  const children = vi.spyOn(HDKey.prototype, "deriveChild");
  const master = vi.spyOn(HDKey, "fromMasterSeed");
  expect(() => key.derive("m/1/bad")).toThrow();
  expect(() => ErgoHDKey.fromMasterSeed(seed, "m/1/bad")).toThrow();
  for (const temporary of [...children.mock.results, ...master.mock.results])
    expect(temporary.value.privateKey).toBeNull();
  expect(key.extendedPrivateKey).toBe(external.privateExtendedKey);
  expect(seed).toEqual(new Uint8Array(32).fill(5));
});

it("wipes the temporary private key copy inside generateProof without mutating the key", () => {
  const secret = Uint8Array.from({ length: 32 }, (_, i) => i + 1);
  const key = new ErgoHDKey({ privateKey: secret });
  const copySpy = vi.spyOn(key, "privateKey", "get");
  const proof = generateProof(Uint8Array.of(1, 2, 3), key);
  expect(proof).toHaveLength(56);
  const returnedCopy = copySpy.mock.results[0]?.value as Uint8Array;
  expect(returnedCopy).toEqual(new Uint8Array(32));
  copySpy.mockRestore();
  expect(key.privateKey).toEqual(secret);
});

it("wipes every temporary private key copy read from the underlying key", () => {
  const read = vi.spyOn(HDKey.prototype, "privateKey", "get");
  const key = ErgoHDKey.fromMasterSeed(new Uint8Array(32).fill(3), "m/0/1");
  const restored = ErgoHDKey.fromExtendedKey(key.deriveChild(2).extendedPrivateKey);
  generateProof(Uint8Array.of(1, 2, 3), restored);
  const copies = read.mock.results.map((x) => x.value).filter((x) => x !== null);
  expect(copies).not.toHaveLength(0);
  for (const copy of copies) expect(copy).toEqual(new Uint8Array(32));
});

it("checks private key presence without reading it", () => {
  const key = ErgoHDKey.fromMasterSeed(new Uint8Array(32).fill(3));
  const neutered = new ErgoHDKey({ publicKey: key.publicKey });
  const read = vi.spyOn(HDKey.prototype, "privateKey", "get");
  expect(key.hasPrivateKey()).toBe(true);
  expect(key.isNeutered()).toBe(false);
  expect(neutered.hasPrivateKey()).toBe(false);
  expect(neutered.isNeutered()).toBe(true);
  key.wipePrivateData();
  expect(key.hasPrivateKey()).toBe(false);
  expect(key.isNeutered()).toBe(true);
  expect(read).not.toHaveBeenCalled();
});

it("doesn't wipe the source key", () => {
  const source = HDKey.fromMasterSeed(new Uint8Array(32).fill(5));
  const encoded = source.privateExtendedKey;
  const key = new ErgoHDKey(source);
  key.wipePrivateData();
  expect(key.privateKey).toBeUndefined();
  expect(source.privateExtendedKey).toBe(encoded);
});

it("rejects options with both private and public keys", () => {
  const { privateKey, publicKey } = ErgoHDKey.fromMasterSeed(new Uint8Array(32).fill(3));
  const options = { privateKey: privateKey as Uint8Array, publicKey };
  expect(() => new ErgoHDKey(options)).toThrow("publicKey and privateKey at same time");
  expect(() => ErgoHDKey.fromExtendedKey(options)).toThrow("publicKey and privateKey at same time");
});

it("preserves versions from keys that aren't instances of the local HDKey class", () => {
  const { publicKey, chainCode } = HDKey.fromMasterSeed(new Uint8Array(32).fill(5));
  const foreign = {
    publicKey: publicKey as Uint8Array,
    chainCode: chainCode as Uint8Array,
    privateKey: null,
    versions: { public: 0x043587cf, private: 0x04358394 }
  } as unknown as HDKey;
  const key = new ErgoHDKey(foreign);
  expect(key.hasPrivateKey()).toBe(false);
  expect(key.extendedPublicKey.startsWith("tpub")).toBe(true);
  expect(key.deriveChild(0).extendedPublicKey.startsWith("tpub")).toBe(true);
});

it("copies public-only keys without chain code", () => {
  const { publicKey } = HDKey.fromMasterSeed(new Uint8Array(32).fill(5));
  const key = new ErgoHDKey(new HDKey({ publicKey: publicKey as Uint8Array }));
  expect(key.publicKey).toEqual(publicKey);
  expect(key.isNeutered()).toBe(true);
  expect(key.isExtended()).toBe(false);
});
