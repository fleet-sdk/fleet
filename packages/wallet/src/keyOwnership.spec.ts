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
