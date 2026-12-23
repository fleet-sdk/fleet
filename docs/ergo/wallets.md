---
description: "The wallet standards (EIPs) and the dApp connector that let wallets and dApps work together."
---

# Wallets and Standards

Ergo applications rarely hold user keys. Instead they ask a wallet to sign. This page introduces the standards that make wallets and dApps interoperable.

**Assumed knowledge:** [Transactions and Fees](/ergo/transactions).

## Ergo Improvement Proposals

Conventions that aren't enforced by the protocol, but that wallets and applications agree to follow, are written down as **Ergo Improvement Proposals (EIPs)**. The ones you'll meet most often with Fleet:

| EIP | What it standardizes | Where it shows up in Fleet |
| --- | --- | --- |
| [EIP-3](https://github.com/ergoplatform/eips/blob/master/eip-0003.md) | Deterministic key derivation (BIP-32/BIP-44 path `m/44'/429'/0'/0`) | `ErgoHDKey`, `ERGO_CHANGE_PATH` |
| [EIP-4](https://github.com/ergoplatform/eips/blob/master/eip-0004.md) | Token metadata in registers `R4`–`R9` | `OutputBuilder.mintToken()` |
| [EIP-12](https://github.com/ergoplatform/eips/pull/23) | The dApp connector between web pages and wallets | `toEIP12Object()`, `EIP12UnsignedTransaction` |
| [EIP-44](https://github.com/ergoplatform/eips/blob/master/eip-0044.md) | Signing arbitrary messages | `ErgoMessage` |

See the full list in [Wallet standards](https://docs.ergoplatform.com/dev/wallet/eip-standards/).

## The dApp Connector (EIP-12)

Browser extension wallets such as Nautilus inject two objects into every web page:

- `ergoConnector`: lets a page ask a specific wallet for access, for example `ergoConnector.nautilus.connect()`.
- `ergo`: available after the user approves. It lists the wallet's boxes and addresses, reports the current height, signs transactions, and submits them.

A dApp built on the connector follows the same loop every time: ask the wallet for boxes and a change address, build an unsigned transaction, ask the wallet to sign it, then submit it. The wallet shows the user what the transaction does before signing, so the user stays in control of their keys.

The wallet expects the unsigned transaction in the **EIP-12 format**, which includes the full contents of every input box (not only its ID) so it can display what is being spent.

Read more: [dApp connector](https://docs.ergoplatform.com/dev/wallet/payments/dApp/).

## How This Maps to Fleet SDK

| Ergo concept | In Fleet |
| --- | --- |
| EIP-12 transaction format | `ErgoUnsignedTransaction.toEIP12Object()` |
| Wallet boxes | Pass `ergo.get_utxos()` straight to `TransactionBuilder.from()` |
| Key derivation (EIP-3) | `ErgoHDKey.fromMnemonic()` ([Keys and Signing](/guide/keys-and-signing)) |
| Message signing (EIP-44) | `ErgoMessage` with `Prover.signMessage()` |

Fleet doesn't wrap the connector API; your code calls `ergo` directly. [Wallet Interaction](/wallet-interaction) shows the whole flow.

## Next Steps

- [Building Transactions](/transaction-building): start the Essentials guide.
- [Wallet Interaction](/wallet-interaction): connect to a browser wallet and sign.
