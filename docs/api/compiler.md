# @fleet-sdk/compiler

Compiles ErgoScript to ErgoTree using Sigma.js. Guide: [Compiling Contracts](/guide/compiling-contracts)

```bash
npm install @fleet-sdk/compiler
```

## compile()

```ts
function compile(script: string, options?: CompilerOptions): ErgoTree
```

- **script**: ErgoScript source.
- **options**: see below.
- **Returns** an [`ErgoTree`](/api/core/models#ergotree) whose default network matches `options.network`.
- **Throws** with the compiler's message for invalid scripts, if `version` isn't an integer from 0 to 3, if `network` is unknown, or if a `map` value is a string that isn't valid hex.

### Options

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `version` | `number` | `1` | ErgoTree version, written to the header. An integer from 0 to 3. Versions above 0 always include the tree size. |
| `segregateConstants` | `boolean` | `true` | Store constants separately from the expression, so they can be replaced with `ErgoTree.replaceConstant()`. |
| `includeSize` | `boolean` | `false` | Version 0 only: include the tree size in the header. |
| `network` | `"mainnet" \| "testnet" \| Network` | `"mainnet"` | Network for addresses in the script and for the returned tree. |
| `map` | `Record<string, string \| SConstant \| Value>` | `{}` | Named constants, referenced by name in the script. Values are `SConstant`s from `@fleet-sdk/serializer`, hex strings, or Sigma.js `Value`s. |

The option types (`CompilerOptions`, `CompilerOptionsForErgoTreeV0` to `CompilerOptionsForErgoTreeV3`, `NamedConstantsMap`) aren't exported by name. Use `Parameters<typeof compile>[1]` to refer to them.

**Example**

```ts
import { compile } from "@fleet-sdk/compiler";
import { SInt } from "@fleet-sdk/serializer";

const tree = compile("sigmaProp(HEIGHT > deadline)", {
  map: { deadline: SInt(1_500_000) },
  network: "testnet"
});

tree.toHex();
tree.toAddress().encode(); // a testnet P2S address
```
