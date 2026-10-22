---
typecheck: cumulative
---

# @fleet-sdk/ageusd-plugin

Mint and redeem AgeUSD coins, such as SigmaUSD's SigUSD and SigRSV. Guide: [AgeUSD (SigmaUSD)](/guide/ageusd)

```bash
npm install @fleet-sdk/ageusd-plugin
```

## Banks

### AgeUSDBank

Reads an AgeUSD bank's state and calculates prices, fees, and limits. Amounts of coins are in base units; ERG amounts are in nanoERG.

```ts
class AgeUSDBank {
  constructor(bankBox: Box<Amount>, oracleBox: Box<Amount>, params: AgeUSDBankParameters);
}
```

- **Throws** `Invalid bank box.` or `Invalid oracle box.` if a box doesn't match `params`.

#### State

| Property | Type | Description |
| --- | --- | --- |
| `bankBox` | `AgeUSDBankBox` | The bank box. Settable; validated on assignment. |
| `oracleBox` | `OracleBox` | The oracle box. Settable; validated on assignment. |
| `oracleRate` | `bigint` | nanoERG per stablecoin base unit, from the oracle. |
| `params` | `AgeUSDBankParameters` | The protocol parameters. |
| `stableCoin`, `reserveCoin`, `nft` | `TokenAmount<Amount>` | The bank's three tokens. |
| `baseReserves` | `bigint` | ERG reserves (0 if below the minimum box value). |
| `liabilities` | `bigint` | ERG owed to stablecoin holders. |
| `equity` | `bigint` | `baseReserves − liabilities`, at least 0. |
| `reserveRatio` | `bigint` | Reserves as a percentage of liabilities, e.g. `400n` for 400%. |
| `circulatingStableCoins`, `circulatingReserveCoins` | `bigint` | Coins in circulation, from `R4` and `R5`. |
| `stableCoinPrice`, `reserveCoinPrice` | `bigint` | nanoERG per base unit. |
| `stableCoinErgRate`, `reserveCoinErgRate` | `bigint` | Base units per ERG. |
| `availableStableCoins`, `availableReserveCoins` | `bigint` | How many can be minted now. |
| `redeemableStableCoins`, `redeemableReserveCoins` | `bigint` | How many can be redeemed now. |
| `implementorAddress` | `string \| undefined` | The address set with `setImplementorFee()`. |

#### Limits and Prices

| Method | Description |
| --- | --- |
| `canMint(amount, coin)` | Whether minting keeps the reserve ratio within limits. |
| `canRedeem(amount, coin)` | Whether redeeming is allowed. |
| `getAvailable(coin)` | Same as `availableStableCoins` or `availableReserveCoins`. |
| `getRedeemable(coin)` | Same as `redeemableStableCoins` or `redeemableReserveCoins`. |
| `getReserveRatioFor(action, amount, coin)` | The reserve ratio after an action. |
| `getMintingCostFor(amount, coin, type?, txFee?)` | nanoERG to pay. `"base"` (default) includes the protocol fee; `"total"` adds the implementor fee and `txFee`. |
| `getRedeemingAmountFor(amount, coin, type?, txFee?)` | nanoERG received. `"base"` deducts the protocol fee; `"total"` also deducts the implementor fee and `txFee`. |
| `getFeeAmountFor(amount, coin, type?, txFee?)` | Fees for an amount. `type` is `"protocol"` (default), `"implementor"`, or `"all"`. |
| `getProtocolFee(nanoergs)` | 2% of an amount. |
| `getImplementorFee(nanoergs)` | The implementor fee for an amount, or `0n` if none is set. |

#### setImplementorFee()

Sets a front-end fee, paid to `address` by `AgeUSDExchangePlugin` and included in `"total"` calculations.

```ts
setImplementorFee(options: ImplementorFeePercentageOptions): AgeUSDBank
setImplementorFee(options: ImplementorFeeCallbackOptions): AgeUSDBank
```

- **percentage** with **precision** (default `3n`): `percentage: 5n` is 0.5%.
- **callback**: computes the fee from an amount.

### SigmaUSDBank

An `AgeUSDBank` configured with [`SIGMA_USD_PARAMETERS`](#sigma-usd-parameters).

```ts
class SigmaUSDBank extends AgeUSDBank {
  constructor(bankBox: AgeUSDBankBox, oracleBox: OracleBox);
}
```

The constructor's types require `R4` and `R5` on the bank box and `R4` on the oracle box. Boxes from a provider have optional registers, so assert the types; the constructor validates the boxes at runtime.

**Example**

```ts
import { type AgeUSDBankBox, type OracleBox, SigmaUSDBank } from "@fleet-sdk/ageusd-plugin";

const [bankBox, oracleBox] = inputs;
const bank = new SigmaUSDBank(bankBox as AgeUSDBankBox, oracleBox as OracleBox);
bank.canMint(100n, "stable");
```

### SIGMA_USD_PARAMETERS

The SigmaUSD mainnet deployment: contract, token IDs (`stableCoinId`, `reserveCoinId`, `nftId`), oracle NFT and decimals, reserve ratio limits (400% to 800%), minimum box value, default reserve coin price, and cooling-off height.

```ts
const SIGMA_USD_PARAMETERS: AgeUSDBankParameters;
```

## AgeUSDExchangePlugin()

Returns a plugin that mints or redeems coins.

```ts
function AgeUSDExchangePlugin(bank: AgeUSDBank, action: AgeUSDExchangeAction): FleetPlugin
```

- **action.mint** or **action.redeem**: `"stable"` or `"reserve"`.
- **action.amount**: coins in base units.
- **action.recipient**: address that receives minted coins or redeemed ERG.
- **action.transactionFee**: when set, the plugin sets the miner fee and, for redemptions, deducts it from the ERG paid out.
- **Throws**, when called, if the bank can't mint or redeem `amount`, with a message stating the limit.

When the transaction is built, the plugin adds the bank box as the first input, the oracle box as the first data input, the updated bank box as output 0, the recipient's box as output 1, and the implementor fee as output 2 when applicable.

**Example**

```ts
import { AgeUSDExchangePlugin } from "@fleet-sdk/ageusd-plugin";
import { RECOMMENDED_MIN_FEE_VALUE, TransactionBuilder } from "@fleet-sdk/core";

new TransactionBuilder(height)
  .from(inputs)
  .extend(AgeUSDExchangePlugin(bank, { mint: "reserve", amount: 1_000n, recipient: changeAddress }))
  .payFee(RECOMMENDED_MIN_FEE_VALUE)
  .sendChangeTo(changeAddress)
  .build();
```

## Types

| Type | Definition |
| --- | --- |
| `AgeUSDBankBox<T extends Amount = Amount>` | `Box<T, R4ToR5Registers>` |
| `OracleBox` | `Box<Amount, OnlyR4Register>` |
| `CoinType` | `"stable" \| "reserve"` |
| `ActionType` | `"minting" \| "redeeming"` |
| `FeeType` | `"protocol" \| "implementor" \| "all"` |
| `ReturnType` | `"base" \| "total"` |
| `ImplementorFeeAmountCallback` | `(amount: bigint) => bigint` |
| `ImplementorFeeCallbackOptions` | `{ callback: ImplementorFeeAmountCallback; address: string }` |
| `ImplementorFeePercentageOptions` | `{ percentage: bigint; precision?: bigint; address: string }` |
| `AgeUSDActionBase` | `{ amount: Amount; recipient?: ErgoAddress \| string; transactionFee?: Amount }` |
| `AgeUSDMintAction` | `AgeUSDActionBase & { mint: CoinType }` |
| `AgeUSDRedeemAction` | `AgeUSDActionBase & { redeem: CoinType }` |
| `AgeUSDExchangeAction` | `AgeUSDMintAction \| AgeUSDRedeemAction` |
| `AgeUSDBankParameters` | `{ contract; minReserveRatio; maxReserveRatio; defaultReserveCoinPrice; minBoxValue; coolingOffHeight; tokens; oracle }` |
| `AgeUSDBankParametersTokens` | `{ stableCoinId; reserveCoinId; nftId }` |
| `AgeUSDBankOracleParameters` | `{ nftId; decimals? }` |
