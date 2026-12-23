---
description: "Address types, and how mainnet and testnet addresses differ."
---

# Addresses and Networks

An Ergo address is a human-friendly encoding of the script that protects a box. This page explains the address types you'll meet and how mainnet and testnet differ.

**Assumed knowledge:** [Boxes, Registers, and Tokens](/ergo/boxes).

## Addresses Encode Scripts

Boxes aren't sent "to an address". They are locked by an **ErgoTree**, a compiled script stored in the box's `R1` register. An address is a compact, checksummed, base58 encoding of that script (or of a hash of it), so people can copy and share it.

Converting between the two is lossless for the common types: given an address you can recover the ErgoTree to put in a box, and given a box's ErgoTree you can display its address.

Every address starts with one byte combining the **network** and the **address type**, followed by the content and a 4-byte checksum. The checksum lets software reject mistyped addresses. See [Address types](https://docs.ergoplatform.com/dev/wallet/address/address_types/) for the exact byte layout.

## Address Types

| Type | Content | Typical use |
| --- | --- | --- |
| **P2PK** (pay to public key) | A public key | Regular wallet addresses. Mainnet P2PK addresses start with `9`. |
| **P2S** (pay to script) | The full ErgoTree | Contracts. These addresses can be long because they contain the whole script. |
| **P2SH** (pay to script hash) | The first 24 bytes of the script's hash | A shorter way to refer to a script. The spender must reveal the script. |

A P2PK box can be spent by whoever holds the matching private key. A P2S box can be spent by whoever satisfies its script, which might require several signatures, a deadline, or a specific output.

## Mainnet and Testnet

Ergo has a production network (**mainnet**) and a test network (**testnet**) with worthless coins. The network is encoded in the address's first byte, so the same public key produces different-looking addresses: mainnet P2PK addresses start with `9`, testnet ones with `3`.

The ErgoTree is the same on both networks. Only the address encoding differs. This means a box doesn't "know" its network; the address prefix exists to stop people from sending real funds to a test address by mistake.

## How This Maps to Fleet SDK

| Ergo concept | In Fleet |
| --- | --- |
| Address | `ErgoAddress` class (`fromBase58`, `fromErgoTree`, `fromPublicKey`, `encode`) |
| Address validation | `validateAddress()` |
| Address types | `AddressType` enum: `P2PK`, `P2SH`, `P2S`, plus `ADH` used by [`ErgoMessage`](/api/core/models#ergomessage) |
| Networks | `Network` enum: `Mainnet` and `Testnet` |
| ErgoTree | `ErgoTree` class, or a hex string wherever a box's `ergoTree` is expected |

Anywhere Fleet asks for a recipient, it accepts a base58 address, an ErgoTree hex string, an `ErgoAddress`, or an `ErgoTree`. See [Working with Addresses](/guide/addresses).

## Next Steps

- [Contracts and ErgoScript](/ergo/contracts): what's inside an ErgoTree.
- [Working with Addresses](/guide/addresses): parse, validate, and convert addresses in code.
