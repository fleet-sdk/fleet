---
description: "Mint a picture NFT that references an image and proves its contents with a hash."
---

# Mint a Picture NFT

**Task:** an artist uploads an image to a web app, which mints an NFT that references the image and proves its contents with a hash.

**Uses:** [Sending and Minting Tokens](/guide/tokens), [Storing Data in Registers](/guide/registers), [Hashing and Encoding](/guide/crypto).

## Solution

```ts
import { OutputBuilder, SAFE_MIN_BOX_VALUE, TransactionBuilder } from "@fleet-sdk/core";
import { sha256, utf8 } from "@fleet-sdk/crypto";
import { SByte, SColl } from "@fleet-sdk/serializer";

const PICTURE_ARTWORK = "0101"; // EIP-4 asset type: NFT, picture

type Artwork = {
  name: string;
  description: string;
  file: Uint8Array; // the image bytes
  url: string; // where the image is hosted, e.g. an IPFS link
};

export async function mintPictureNft(artwork: Artwork): Promise<string> {
  const owner = await ergo.get_change_address();

  const nftBox = new OutputBuilder(SAFE_MIN_BOX_VALUE, owner)
    .mintToken({ name: artwork.name, amount: 1n, decimals: 0 })
    .setAdditionalRegisters({
      R4: SColl(SByte, utf8.decode(artwork.name)),
      R5: SColl(SByte, utf8.decode(artwork.description)),
      R6: SColl(SByte, utf8.decode("0")), // decimals, as text
      R7: SColl(SByte, PICTURE_ARTWORK), // [!code highlight]
      R8: SColl(SByte, sha256(artwork.file)), // [!code highlight]
      R9: SColl(SByte, utf8.decode(artwork.url)) // [!code highlight]
    });

  const transaction = new TransactionBuilder(await ergo.get_current_height())
    .from(await ergo.get_utxos())
    .to(nftBox)
    .sendChangeTo(owner)
    .payMinFee()
    .build();

  const signed = await ergo.sign_tx(transaction.toEIP12Object());
  return ergo.submit_tx(signed);
}
```

## How It Works

1. **An NFT is a token with a supply of one and no decimals.** `mintToken({ amount: 1n, decimals: 0 })` creates it.
2. **All six registers are written by hand.** Fleet fills in `R4`–`R6` only when an output has no registers. Because this output needs `R7`–`R9`, and registers must be densely packed, the example writes all six.
3. **EIP-4 artwork registers.** `R7` holds the asset type, `0x01 0x01` for a picture. `R8` holds the SHA-256 hash of the image, so anyone can check that the file at the link is the original. `R9` holds the link as UTF-8 text.
4. **Text values are UTF-8 byte collections,** including the decimals in `R6`.

For audio (`0x01 0x02`) and video (`0x01 0x03`) NFTs, change `R7`; see [EIP-4](https://github.com/ergoplatform/eips/blob/master/eip-0004.md) for the full list. Marketplaces and auction houses may expect additional conventions such as [EIP-24](https://github.com/ergoplatform/eips/blob/master/eip-0024.md) for royalties.

## Next Steps

- [Burn Tokens](/cookbook/burn-tokens): destroy tokens you no longer want.
- [Store and Read Register Data](/cookbook/register-data): read register data back from the chain.
