---
typecheck: cumulative
---

# AgeUSD (SigmaUSD)

[SigmaUSD](https://sigmausd.io/) is an instance of the AgeUSD protocol: a bank contract that mints a USD-pegged **stablecoin** (SigUSD) and a **reserve coin** (SigRSV) against ERG, using an oracle for the ERG/USD price. `@fleet-sdk/ageusd-plugin` reads the bank's state, calculates prices and fees, and builds mint and redeem transactions.

**Assumed knowledge:** [Writing Plugins](/guide/plugins), [Spending from Contracts](/guide/contract-interaction), and [Reading the Blockchain](/guide/blockchain-providers).

::: code-group

```bash [npm]
npm install @fleet-sdk/ageusd-plugin
```

```bash [pnpm]
pnpm add @fleet-sdk/ageusd-plugin
```

```bash [yarn]
yarn add @fleet-sdk/ageusd-plugin
```

```bash [bun]
bun add @fleet-sdk/ageusd-plugin
```

:::

## How the Bank Works

The bank is a single box holding the ERG reserves, the unminted supply of both coins, and an identifying NFT. Its registers record how many of each coin are in circulation. Minting a coin pays ERG into the bank; redeeming returns coins and takes ERG out, each with a 2% protocol fee.

The **reserve ratio** is the bank's ERG reserves divided by what it owes stablecoin holders. The contract enforces two limits on it:

- Stablecoins can be minted only while the ratio stays at or above **400%**, so the peg stays backed.
- Reserve coins can be minted only while it stays at or below **800%**, and redeemed only while it stays at or above 400%.

Stablecoins can always be redeemed. When the ratio is outside the limits, some actions are temporarily unavailable, and your interface needs to say so.

## Loading the Bank's State

Fetch the bank box and the oracle box by their NFTs, then create a `SigmaUSDBank`:

```ts
import { type AgeUSDBankBox, type OracleBox, SIGMA_USD_PARAMETERS, SigmaUSDBank } from "@fleet-sdk/ageusd-plugin";
import { ErgoGraphQLProvider } from "@fleet-sdk/blockchain-providers";

const provider = new ErgoGraphQLProvider("https://gql.ergoplatform.com/");

const [bankBox] = await provider.getBoxes({ where: { tokenId: SIGMA_USD_PARAMETERS.tokens.nftId } });
const [oracleBox] = await provider.getBoxes({ where: { tokenId: SIGMA_USD_PARAMETERS.oracle.nftId } });

// The constructor checks both boxes at runtime; the assertions tell TypeScript
// that the registers it requires are present.
const bank = new SigmaUSDBank(bankBox as AgeUSDBankBox, oracleBox as OracleBox);

bank.reserveRatio; // e.g. 314n, meaning 314%
bank.stableCoinPrice; // nanoERG per 0.01 SigUSD
bank.reserveCoinPrice; // nanoERG per SigRSV
```

The constructor validates both boxes against the protocol parameters (contract, token IDs, and register types) and throws on a mismatch, so a wrong box can't slip through the type assertions.

## Quoting a Price

Before showing a button, check whether the action is possible and what it costs. Amounts are in each coin's base unit: SigUSD has 2 decimals, so `100n` is 1.00 SigUSD.

```ts
const amount = 100n; // 1.00 SigUSD

if (bank.canMint(amount, "stable")) {
  const total = bank.getMintingCostFor(amount, "stable", "total", 1_100_000n); // includes fees
  console.log(`Minting 1.00 SigUSD costs ${total} nanoERG`);
} else {
  console.log(`Minting is paused. Available: ${bank.getAvailable("stable")}`);
}
```

`getRedeemingAmountFor()` gives the ERG a redemption returns, and `getFeeAmountFor()` breaks a cost down into protocol and implementor fees.

## Minting and Redeeming

`AgeUSDExchangePlugin` adds the bank box as an input, recreates it with updated reserves and circulation, adds the oracle as a data input, and creates the recipient's output:

```ts
import { AgeUSDExchangePlugin } from "@fleet-sdk/ageusd-plugin";
import { RECOMMENDED_MIN_FEE_VALUE, TransactionBuilder } from "@fleet-sdk/core";

const mintTransaction = new TransactionBuilder(height)
  .from(inputs)
  .extend(AgeUSDExchangePlugin(bank, { mint: "stable", amount: 100n, recipient: changeAddress }))
  .payFee(RECOMMENDED_MIN_FEE_VALUE)
  .sendChangeTo(changeAddress)
  .build();
```

To redeem, use `redeem` instead of `mint`, and pass the miner fee as `transactionFee` so the plugin can subtract it from the ERG paid out:

```ts
const redeemTransaction = new TransactionBuilder(height)
  .from(inputs) // must hold the SigUSD being redeemed
  .extend(
    AgeUSDExchangePlugin(bank, {
      redeem: "stable",
      amount: 100n,
      recipient: changeAddress,
      transactionFee: RECOMMENDED_MIN_FEE_VALUE
    })
  )
  .sendChangeTo(changeAddress)
  .build();
```

The plugin throws when it's created if the bank can't perform the action for that amount, with a message stating the current limit.

## Earning an Implementor Fee

Front ends can charge their own fee on each exchange. Set it on the bank before creating the plugin. A percentage uses a precision of 3 decimal places by default, so `percentage: 5n` means 0.5%:

```ts
bank.setImplementorFee({ percentage: 5n, address: "9fhJkRaSoPfzE9rA3e4ptK51xvyNsLKonYN1xje5LWaLukx7iX2" });
```

The plugin then adds an output paying the fee to that address, and the quoting methods include it in `"total"` costs. For other fee models, pass a `callback` that receives the base amount and returns the fee.

## Other AgeUSD Deployments

`SigmaUSDBank` is `AgeUSDBank` preconfigured with `SIGMA_USD_PARAMETERS`. For another AgeUSD deployment, construct an `AgeUSDBank` with that deployment's contract, token IDs, and limits as an `AgeUSDBankParameters` object.

## Next Steps

- [Cookbook](/cookbook/): complete, end-to-end tasks.
- [`@fleet-sdk/ageusd-plugin` reference](/api/ageusd-plugin).
