import { FleetError } from "@fleet-sdk/common";
import { describe, expect, it } from "vitest";
import * as errors from ".";

describe("Core errors", () => {
  it.each([
    new errors.DuplicateInputError("id"),
    new errors.DuplicateInputSelectionError(),
    new errors.InsufficientBoxValue(0, 1n, 2n),
    new errors.InsufficientInputs({ nanoErgs: 1n }),
    new errors.InsufficientTokenAmount(),
    new errors.InvalidAddress("address"),
    new errors.InvalidInput("id"),
    new errors.InvalidRegistersPacking(),
    new errors.MalformedTransaction("reason"),
    new errors.MaxTokensOverflow(),
    new errors.NotAllowedTokenBurning(),
    new errors.NotFoundError(),
    new errors.UndefinedCreationHeight(),
    new errors.UndefinedMintingContext(),
    new errors.UnresolvedContextExtension("id", ["0"]),
    new errors.NonStandardizedMinting()
  ])("Should extend FleetError and be named after its class: $name", (error) => {
    expect(error).toBeInstanceOf(FleetError);
    expect(error.name).not.toBe("Error");
    expect(error.name).toBe(error.constructor.name);
  });

  it("Should describe the missing value", () => {
    expect(new errors.UndefinedCreationHeight().message).toContain("Creation Height");
    expect(new errors.UndefinedMintingContext().message).toContain("Minting context");
  });
});
