---
description: "Store typed data on-chain in registers and read it back."
typecheck: cumulative
---

# Store and Read Register Data

**Task:** a guestbook dApp stores each visitor's message on-chain, together with the visitor's public key and the time it was signed, and lists all messages by reading them back from the blockchain.

**Uses:** [Storing Data in Registers](/guide/registers), [Reading the Blockchain](/guide/blockchain-providers).

## Writing an Entry

Each entry is a box sent to the guestbook's address, holding three registers:

| Register | Type | Content |
| --- | --- | --- |
| `R4` | `Coll[Byte]` | The message, as UTF-8 |
| `R5` | `GroupElement` | The author's public key |
| `R6` | `Long` | Unix time in milliseconds |

```ts
import { ErgoAddress, OutputBuilder, SAFE_MIN_BOX_VALUE, TransactionBuilder } from "@fleet-sdk/core";
import { utf8 } from "@fleet-sdk/crypto";
import { SByte, SColl, SGroupElement, SLong } from "@fleet-sdk/serializer";

const GUESTBOOK = "9fhJkRaSoPfzE9rA3e4ptK51xvyNsLKonYN1xje5LWaLukx7iX2";

export async function signGuestbook(message: string): Promise<string> {
  const author = await ergo.get_change_address();
  const [authorKey] = ErgoAddress.fromBase58(author).getPublicKeys();

  const entry = new OutputBuilder(SAFE_MIN_BOX_VALUE, GUESTBOOK).setAdditionalRegisters({
    R4: SColl(SByte, utf8.decode(message)),
    R5: SGroupElement(authorKey),
    R6: SLong(BigInt(Date.now()))
  });

  const transaction = new TransactionBuilder(await ergo.get_current_height())
    .from(await ergo.get_utxos())
    .to(entry)
    .sendChangeTo(author)
    .payMinFee()
    .build();

  return ergo.submit_tx(await ergo.sign_tx(transaction.toEIP12Object()));
}
```

## Reading Entries Back

```ts
import { ErgoGraphQLProvider } from "@fleet-sdk/blockchain-providers";
import { Network } from "@fleet-sdk/core";
import { decode } from "@fleet-sdk/serializer";

type GuestbookEntry = { message: string; author: string; signedAt: Date };

export async function readGuestbook(): Promise<GuestbookEntry[]> {
  const provider = new ErgoGraphQLProvider("https://gql.ergoplatform.com/");
  const boxes = await provider.getBoxes({ where: { address: GUESTBOOK } });

  const entries: GuestbookEntry[] = [];
  for (const box of boxes) {
    const message = decode<Uint8Array>(box.additionalRegisters.R4);
    const authorKey = decode<Uint8Array>(box.additionalRegisters.R5);
    const signedAt = decode<bigint>(box.additionalRegisters.R6);

    // Anyone can send a box to this address: skip boxes that don't match the format.
    if (message?.type.toString() !== "SColl[SByte]") continue;
    if (authorKey?.type.toString() !== "SGroupElement") continue;
    if (signedAt?.type.toString() !== "SLong") continue;

    entries.push({
      message: utf8.encode(message.data),
      author: ErgoAddress.fromPublicKey(authorKey.data, Network.Mainnet).encode(),
      signedAt: new Date(Number(signedAt.data))
    });
  }
  return entries;
}
```

## How It Works

1. **Every value has an ErgoScript type.** Text becomes a `Coll[Byte]`, the public key a `GroupElement`, and the timestamp a `Long`, which takes a `bigint`.
2. **Registers are filled in order,** `R4` to `R6`, with no gaps.
3. **Reading checks types, not just presence.** Anyone can create a box at any address with any registers. `decode()` returns `undefined` for missing or malformed values, and the type check rejects boxes in a different format.
4. **The data is public and permanent.** Register contents are visible to everyone and stay on-chain as long as the box exists. Don't store personal data you may need to delete.

The registers prove what was *written*, not who wrote it: anyone could put someone else's public key in `R5`. To prove authorship, have the author [sign a message](/guide/keys-and-signing#signing-a-message) or enforce it in a contract.

## Next Steps

- [Test a Time-Locked Contract](/cookbook/time-locked-contract): have a contract read registers.
- [Serializing Sigma Data](/guide/serialization): every type and how it decodes.
