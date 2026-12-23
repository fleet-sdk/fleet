---
"@fleet-sdk/core": minor
---

**Behavior change:** enforce the minimum box value for ERG-only and isolated ERG change boxes. Builds that previously produced dust change now select additional inputs, or throw `InsufficientInputs` when none are available
