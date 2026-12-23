import type { SignedTransaction, UnsignedTransaction } from "@fleet-sdk/common";
import { expectTypeOf, it } from "vitest";
import { deserializeTransaction } from "./transactionSerializer";

declare const bytes: Uint8Array;
declare const signed: boolean;

it("returns the transaction type selected by the signed option", () => {
  expectTypeOf(deserializeTransaction(bytes, { signed: true })).toEqualTypeOf<SignedTransaction>();
  expectTypeOf(
    deserializeTransaction(bytes, { signed: false })
  ).toEqualTypeOf<UnsignedTransaction>();
});

it("returns either type when the shape is not known at compile time", () => {
  type Either = SignedTransaction | UnsignedTransaction;

  expectTypeOf(deserializeTransaction(bytes)).toEqualTypeOf<Either>();
  expectTypeOf(deserializeTransaction(bytes, { signed })).toEqualTypeOf<Either>();
});

it("keeps accepting an explicit transaction type without options", () => {
  expectTypeOf(deserializeTransaction<SignedTransaction>(bytes)).toEqualTypeOf<SignedTransaction>();
});
