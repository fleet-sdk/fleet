---
"@fleet-sdk/wallet": patch
---

Make `ErgoHDKey` own its key material: temporary private key copies made during import, derivation and signing are now wiped after use. **Behavior change:** calling `wipePrivateData()` on an `ErgoHDKey` created from an `HDKey` no longer wipes the source `HDKey`, which must now be wiped separately. The `hasPrivateKey()` type guard also no longer implies that `chainCode` is present; use `isExtended()` for that.
