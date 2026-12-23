---
description: "What a box contains: value, tokens, registers, and the script that protects it."
---

# Boxes, Registers, and Tokens

A **box** is Ergo's unit of state: it holds value, optional tokens and data, and the script that protects it. This page explains what's inside one.

**Assumed knowledge:** [Ergo and the eUTXO Model](/ergo/).

## What a Box Contains

Every box has ten registers, `R0` through `R9`. The first four are mandatory and always present:

| Register | Holds | In Fleet's `Box` type |
| --- | --- | --- |
| `R0` | Value in nanoERG | `value` |
| `R1` | Protecting script, as a serialized ErgoTree | `ergoTree` |
| `R2` | Tokens, as `(tokenId, amount)` pairs | `assets` |
| `R3` | Creation height, plus the creating transaction ID and output index | `creationHeight`, `transactionId`, `index` |

`R4` to `R9` are optional and hold custom data (see [Registers](#registers) below).

A box is identified by its **box ID**: the Blake2b-256 hash of its serialized contents. Because the contents include the ID of the transaction that created it and its position in that transaction's outputs, no two boxes share an ID. A box is never modified; spending it destroys it.

Here is a box as Fleet and most Ergo tools represent it:

```json
{
  "boxId": "75fb2ed07ba420467fdd422738826c2951973894b1d532cfd9f4ce997cda9997",
  "value": "1000000000",
  "ergoTree": "0008cd03fe069cc37c9496306720b313919db2a5de88f6bb83d82fd60522b263e9eb4d06",
  "creationHeight": 1934884,
  "assets": [],
  "additionalRegisters": {},
  "transactionId": "d95796db5f62c37a66edbf7906b2c8aec71de502187c80b6908acea2028c4509",
  "index": 0
}
```

Read more: [Box](https://docs.ergoplatform.com/dev/data-model/box/).

## ERG and nanoERG

Box values are integers in **nanoERG**: 1 ERG = 1,000,000,000 nanoERG. [Amounts and Decimals](/ergo/amounts) explains why amounts are integers and how Fleet represents them.

## Registers

The optional registers `R4` to `R9` store typed values: integers, byte arrays, group elements (public keys), collections, tuples, and more. Contracts read them with typed accessors such as `SELF.R4[Long]`.

Two rules matter when you write registers:

- **Values are serialized.** A register holds the binary encoding of a typed *Sigma constant*, not a JavaScript value. The hex string `0e0948656c6c6f20457267` is the byte collection for `"Hello Erg"`.
- **Registers are densely packed.** You can't leave a gap. To use `R6`, you must also fill `R4` and `R5`.

Read more: [Registers](https://docs.ergoplatform.com/dev/data-model/box/registers/).

## Tokens

Tokens are native to Ergo: they live in a box's `R2` register next to ERG, not inside a contract. A token is identified by a 32-byte **token ID** and moves between boxes like ERG does.

### Minting

A transaction can create a new token only if the token's ID equals the **box ID of the transaction's first input**. Since a transaction has one first input, **only one new token type can be minted per transaction**. The full supply is decided at minting time; later transactions can move or burn tokens, but never mint more of the same ID.

The protocol doesn't store a token's name or decimals. By convention ([EIP-4](https://github.com/ergoplatform/eips/blob/master/eip-0004.md)), the box that mints a token describes it in its registers:

| Register | EIP-4 meaning | Encoding |
| --- | --- | --- |
| `R4` | Name | UTF-8 bytes |
| `R5` | Description | UTF-8 bytes |
| `R6` | Number of decimals | UTF-8 bytes of the number as text, such as `"2"` |
| `R7`–`R9` | Optional asset type data, used by NFTs | See below |

Decimals are presentation only. On-chain amounts are always integers; a token with 2 decimals and an amount of `150` displays as `1.50`. See [Decimals Are Display Metadata](/ergo/amounts#decimals-are-display-metadata).

### NFTs

A non-fungible token (NFT) is a token minted with an amount of 1 and zero decimals. EIP-4 adds three registers for artwork NFTs: `R7` holds the asset type (for example the bytes `0x01 0x01` for a picture), `R8` holds the SHA-256 hash of the content, and `R9` optionally holds a link to it.

Read more: [Tokens](https://docs.ergoplatform.com/dev/data-model/box/tokens/) and [Creating NFTs](https://docs.ergoplatform.com/dev/tokens/nfts/create/).

### Burning

ERG can never be destroyed, but tokens can. If a transaction's inputs hold more of a token than its outputs, the difference is **burned**. That is useful when intended and catastrophic when not, which is why Fleet refuses to build a transaction that burns tokens unless you say so explicitly.

Read more: [Burning tokens](https://docs.ergoplatform.com/dev/tokens/burn/).

## How This Maps to Fleet SDK

| Ergo concept | In Fleet |
| --- | --- |
| Box | `Box<Amount>` type, `ErgoBox` class |
| Register values | Constructors such as `SInt`, `SLong`, and `SColl` in `@fleet-sdk/serializer` ([Storing Data in Registers](/guide/registers)) |
| Dense packing | `OutputBuilder.build()` throws `InvalidRegistersPacking` on a gap |
| Tokens in an output | `OutputBuilder.addTokens()`, `addNfts()` ([Sending and Minting Tokens](/guide/tokens)) |
| EIP-4 minting | `OutputBuilder.mintToken()` fills `R4`–`R6` for you |
| Burning | `TransactionBuilder.burnTokens()` ([Burning Tokens](/token-burning)) |

## Next Steps

- [Amounts and Decimals](/ergo/amounts): why every amount is an integer.
- [Transactions and Fees](/ergo/transactions): how boxes are spent and created.
