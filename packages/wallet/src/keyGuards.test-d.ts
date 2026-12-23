import { expectTypeOf, it } from "vitest";
import type { ErgoHDKey } from "./ergoHDKey";

declare const key: ErgoHDKey;

it("refines private material independently of extended key material", () => {
  if (key.hasPrivateKey()) {
    expectTypeOf(key.privateKey).toEqualTypeOf<Uint8Array>();
    expectTypeOf(key.chainCode).toEqualTypeOf<Uint8Array | undefined>();
    if (key.isExtended()) expectTypeOf(key.chainCode).toEqualTypeOf<Uint8Array>();
  }
});

it("keeps the key type on both branches of isNeutered()", () => {
  if (key.isNeutered()) {
    expectTypeOf(key).toEqualTypeOf<ErgoHDKey>();
    return;
  }

  expectTypeOf(key).toEqualTypeOf<ErgoHDKey>();
  expectTypeOf(key.publicKey).toEqualTypeOf<Uint8Array>();
});
