import type { Amount, Box } from "@fleet-sdk/common";
import { AgeUSDBank } from "./ageUsdBank";
import { SIGMA_USD_PARAMETERS } from "./sigmaUsdParameters";

export class SigmaUSDBank extends AgeUSDBank {
  constructor(bankBox: Box<Amount>, oracleBox: Box<Amount>) {
    super(bankBox, oracleBox, SIGMA_USD_PARAMETERS);
  }
}
