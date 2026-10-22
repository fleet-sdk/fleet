---
"@fleet-sdk/common": patch
---

Fix `undecimalize()` parsing: accept `,` as a decimal mark by default, truncate decimal places beyond `decimals` instead of scaling the result up, and throw on non-numeric input instead of stripping non-digits
