import { expectTypeOf, it } from "vitest";
import { blake2b256 } from "./hashes";

it("accepts structurally compatible hash options", () => {
  const options = { key: "01", dkLen: 16 };
  expectTypeOf(blake2b256("00", options)).toEqualTypeOf<Uint8Array>();
  // @ts-expect-error A width override is not a supported fixed-width option.
  blake2b256("00", { dkLen: 16 });
});
