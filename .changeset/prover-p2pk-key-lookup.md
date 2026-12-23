---
"@fleet-sdk/wallet": minor
---

**Behavior change:** restrict the automatic key lookup of `Prover.signTransaction()` to P2PK inputs. Inputs guarded by any other script now require an explicit `KeyMap` entry by input index, even when a single key is provided
