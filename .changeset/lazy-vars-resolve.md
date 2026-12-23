---
"@fleet-sdk/core": minor
---

`ErgoUnsignedInput.setContextExtension()` now accepts callbacks, which are resolved during `TransactionBuilder.build()`. Use `(ctx) => SInt(ctx.outputIndex(output))` to reference the final index of an output
