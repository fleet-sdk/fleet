// Documentation quality checks, run with `pnpm docs:check`.
//
// 1. Type-checks ```ts blocks in docs/**/*.md against the SDK sources. On API pages,
//    only examples (blocks after an "**Example**" label) are checked; signatures aren't.
// 2. Verifies every public export of every package appears in the API reference.
// 3. Enforces the callout rules: at most two per page, never two in a row.
// 4. Verifies every page is reachable from the nav or sidebar.
// 5. Verifies every guide and cookbook page ends with a "Next Steps" section.

import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import {
  API,
  flattenDiagnosticMessage,
  ModuleKind,
  ModuleResolutionKind,
  ScriptTarget
} from "typescript/sync";

const DOCS = join(dirname(fileURLToPath(import.meta.url)), "../..");
const ROOT = join(DOCS, "..");
const OUT = join(DOCS, ".vitepress/.examples");
const SKIP_MARKER = "<!-- no-typecheck -->";
const EXCLUDED = new Set(["OUTLINE.md", "STYLE_GUIDE.md", "MIGRATION_NOTICE.md", "DOCS_TODO.md"]);

type Page = { path: string; rel: string; lines: string[] };
type Block = { start: number; skip: boolean; signature: boolean; code: string[] };
type Range = { from: number; mdLine: number };
type Origin = { page: string; ranges: Range[]; offset: number };

const ENTRIES: Record<string, string> = {
  "@fleet-sdk/common": "packages/common/src/index.ts",
  "@fleet-sdk/crypto": "packages/crypto/src/index.ts",
  "@fleet-sdk/serializer": "packages/serializer/src/index.ts",
  "@fleet-sdk/core": "packages/core/src/index.ts",
  "@fleet-sdk/wallet": "packages/wallet/src/index.ts",
  "@fleet-sdk/wallet/wordlists": "packages/wallet/src/wordlists.ts",
  "@fleet-sdk/compiler": "packages/compiler/src/index.ts",
  "@fleet-sdk/mock-chain": "packages/mock-chain/src/index.ts",
  "@fleet-sdk/blockchain-providers": "packages/blockchain-providers/src/index.ts",
  "@fleet-sdk/babel-fees-plugin": "plugins/babel-fees/src/index.ts",
  "@fleet-sdk/ageusd-plugin": "plugins/ageusd/src/index.ts"
};

const API_PAGES: Record<string, string[]> = {
  "@fleet-sdk/common": ["api/common.md"],
  "@fleet-sdk/crypto": ["api/crypto.md"],
  "@fleet-sdk/serializer": ["api/serializer.md"],
  "@fleet-sdk/core": [
    "api/core/transaction-builder.md",
    "api/core/output-builder.md",
    "api/core/box-selection.md",
    "api/core/models.md",
    "api/core/errors.md"
  ],
  "@fleet-sdk/wallet": ["api/wallet.md"],
  "@fleet-sdk/wallet/wordlists": ["api/wallet.md"],
  "@fleet-sdk/compiler": ["api/compiler.md"],
  "@fleet-sdk/mock-chain": ["api/mock-chain.md"],
  "@fleet-sdk/blockchain-providers": ["api/blockchain-providers.md"],
  "@fleet-sdk/babel-fees-plugin": ["api/babel-fees-plugin.md"],
  "@fleet-sdk/ageusd-plugin": ["api/ageusd-plugin.md"]
};

const BASE_OPTIONS = {
  target: ScriptTarget.ESNext,
  module: ModuleKind.ESNext,
  moduleResolution: ModuleResolutionKind.Bundler,
  skipLibCheck: true
};

const api = new API({ cwd: ROOT });
const failures: string[] = [];
const fail = (msg: string) => failures.push(msg);

function listPages(dir = DOCS): string[] {
  const pages: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".") || entry.name === "node_modules") continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) pages.push(...listPages(path));
    else if (entry.name.endsWith(".md") && !EXCLUDED.has(relative(DOCS, path))) pages.push(path);
  }
  return pages.sort();
}

const pages: Page[] = listPages().map((path) => ({
  path,
  rel: relative(DOCS, path),
  lines: readFileSync(path, "utf8").split("\n")
}));

// 1. Type-check examples ------------------------------------------------------

function extractBlocks(page: Page): Block[] {
  const blocks: Block[] = [];
  let open: Block | undefined;
  for (let i = 0; i < page.lines.length; i++) {
    const line = page.lines[i];
    if (!open) {
      const match = /^\s*```(ts|typescript)\b/.exec(line);
      if (!match) continue;
      let prev = i - 1;
      while (prev >= 0 && page.lines[prev].trim() === "") prev--;
      const previous = prev >= 0 ? page.lines[prev].trim() : "";
      // API pages mix signatures (declarations, not runnable) with examples.
      // There, only blocks introduced by an "**Example**" label are checked.
      const signature = page.rel.startsWith("api/") && !previous.startsWith("**Example");
      const skip = previous === SKIP_MARKER;
      open = { start: i + 1, skip, signature, code: [] };
    } else if (/^\s*```\s*$/.test(line)) {
      blocks.push(open);
      open = undefined;
    } else {
      // removed lines of a diff are intentionally outdated code
      open.code.push(line.includes("[!code --]") ? "" : line);
    }
  }
  return blocks;
}

// Examples show imports once per page, like the Vue docs: the first block that uses
// a name imports it, and later blocks on the same page may omit that import. The
// checker re-adds only imports that appeared earlier on the page; any other SDK
// name that isn't imported is reported as an [imports] problem.
function collectExports(): Record<string, string[]> {
  const program = api.createProgram(
    Object.values(ENTRIES).map((file) => join(ROOT, file)),
    BASE_OPTIONS
  );
  const { checker } = program.getProject();
  const byPackage: Record<string, string[]> = {};
  for (const [name, file] of Object.entries(ENTRIES)) {
    const source = program.getSourceFile(join(ROOT, file));
    const symbol = source && checker.getSymbolAtLocation(source);
    if (!symbol) throw new Error(`Can't read the exports of ${name} from ${file}`);
    byPackage[name] = checker.getExportsOfModule(symbol).map((s) => s.name);
  }
  return byPackage;
}

const exportsByPackage = collectExports();
const sdkNames = new Set(Object.values(exportsByPackage).flat());

function parseImports(code: string): Map<string, string> {
  const imports = new Map<string, string>(); // name -> module
  for (const match of code.matchAll(/import\s+(?:type\s+)?\{([^}]*)\}\s*from\s*"([^"]+)"/g)) {
    for (const part of match[1].split(",")) {
      const name = part
        .trim()
        .replace(/^type\s+/, "")
        .split(/\s+as\s+/)
        .pop();
      if (name) imports.set(name, match[2]);
    }
  }
  return imports;
}

function withPageImports(code: string, pageImports: Map<string, string>) {
  const own = parseImports(code);
  const needed = new Map<string, string[]>(); // module -> names
  for (const [name, module] of pageImports) {
    if (own.has(name)) continue;
    const id = name.replace(/[$]/g, "\\$&");
    if (!new RegExp(`(?<![.\\w$])${id}(?![\\w$])`).test(code)) continue;
    if (new RegExp(`\\b(const|let|var|function|class|type|interface)\\s+${id}\\b`).test(code))
      continue;
    needed.set(module, [...(needed.get(module) ?? []), name]);
  }
  const header = [...needed].map(
    ([module, names]) => `import { ${names.join(", ")} } from "${module}";`
  );
  return { code: `${header.join("\n")}\n${code}`, offset: header.length + 1, own };
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

// Pages with `typecheck: cumulative` in their frontmatter build on earlier blocks
// (a narrative that declares `chain`, then uses it), so all their blocks are
// checked together as one module. Other pages check each block on its own.
const isCumulative = (page: Page) => {
  if (page.lines[0] !== "---") return false;
  const end = page.lines.indexOf("---", 1);
  return page.lines.slice(1, end).some((line) => /^typecheck:\s*cumulative\s*$/.test(line));
};

const sourceMap = new Map<string, Origin>();
let checked = 0;
let skipped = 0;
let signatures = 0;
for (const page of pages) {
  const blocks = extractBlocks(page).filter((block) => {
    if (block.signature) signatures++;
    else if (block.skip) skipped++;
    return !block.skip && !block.signature;
  });
  checked += blocks.length;
  const units = isCumulative(page)
    ? blocks.length
      ? [blocks]
      : []
    : blocks.map((block) => [block]);

  const pageImports = new Map<string, string>();
  for (const [index, unit] of units.entries()) {
    const file = join(OUT, `${page.rel.replace(/[/.]/g, "_")}__${index}.ts`);
    const ranges: Range[] = [];
    const body: string[] = [];
    for (const block of unit) {
      ranges.push({ from: body.length, mdLine: block.start });
      body.push(...block.code);
    }
    const { code, offset, own } = withPageImports(body.join("\n"), pageImports);
    for (const [name, module] of own) if (!pageImports.has(name)) pageImports.set(name, module);
    writeFileSync(file, `${code}\nexport {};\n`);
    sourceMap.set(file, { page: page.rel, ranges, offset });
  }
}

const paths: Record<string, string[]> = {};
for (const [name, file] of Object.entries(ENTRIES)) paths[name] = [join(ROOT, file)];

const program = api.createProgram(
  [...sourceMap.keys(), join(DOCS, ".vitepress/scripts/prelude.d.ts")],
  {
    ...BASE_OPTIONS,
    lib: ["lib.esnext.d.ts", "lib.dom.d.ts"],
    strict: true,
    noEmit: true,
    resolveJsonModule: true,
    esModuleInterop: true,
    paths
  }
);

const diagnostics = [
  ...program.getConfigFileParsingDiagnostics(),
  ...program.getProgramDiagnostics(),
  ...program.getGlobalDiagnostics(),
  ...program.getSyntacticDiagnostics(),
  ...program.getSemanticDiagnostics()
];

for (const diagnostic of diagnostics) {
  const file = diagnostic.fileName;
  const origin = file && sourceMap.get(file);
  if (!origin) {
    if (file?.startsWith(OUT) || !file)
      fail(`[types] ${flattenDiagnosticMessage(diagnostic, "\n")}`);
    continue;
  }
  const line = diagnostic.startPosition?.line ?? 0;
  const bodyLine = line - origin.offset;
  const range = origin.ranges.findLast((r) => r.from <= bodyLine) ?? origin.ranges[0];
  const message = flattenDiagnosticMessage(diagnostic, "\n");
  const location = `${origin.page}:${range.mdLine + (bodyLine - range.from) + 1}`;
  const missing = /^Cannot find name '([^']+)'/.exec(message)?.[1];
  if (missing && sdkNames.has(missing)) {
    fail(`[imports] ${location} '${missing}' is used before any block on the page imports it`);
  } else {
    fail(`[types] ${location} ${message}`);
  }
}

api.close();

// 2. API coverage --------------------------------------------------------------

let exportCount = 0;
for (const name of Object.keys(ENTRIES)) {
  const docs = API_PAGES[name].map((p) => readFileSync(join(DOCS, p), "utf8")).join("\n");
  for (const exportedName of exportsByPackage[name]) {
    const exported = { name: exportedName };
    exportCount++;
    const id = exported.name.replace(/[$]/g, "\\$&");
    const heading = new RegExp(`^#{2,4} \`?${id}\`?(\\(|\\s|$)`, "m");
    const tableRow = new RegExp(`^\\| \`${id}(\`|<)`, "m");
    if (!heading.test(docs) && !tableRow.test(docs)) {
      fail(
        `[api] ${name} export '${exported.name}' is not documented in ${API_PAGES[name].join(", ")}`
      );
    }
  }
}

// 3. Callouts ------------------------------------------------------------------

const CALLOUT = /^:::\s*(tip|warning|danger|info|details|note|important|caution)\b/;
for (const page of pages) {
  let count = 0;
  let lastCalloutClose = -1;
  const stack: string[] = [];
  let inFence = false;
  for (let i = 0; i < page.lines.length; i++) {
    const line = page.lines[i].trim();
    if (line.startsWith("```")) inFence = !inFence;
    if (inFence) continue;
    if (CALLOUT.test(line)) {
      count++;
      const between = page.lines
        .slice(lastCalloutClose + 1, i)
        .join("")
        .trim();
      if (lastCalloutClose >= 0 && between === "")
        fail(`[callouts] ${page.rel}:${i + 1} two callouts in a row`);
      stack.push("callout");
    } else if (line.startsWith(":::") && line !== ":::") {
      stack.push("other");
    } else if (line === ":::" && stack.length) {
      if (stack.pop() === "callout") lastCalloutClose = i;
    }
  }
  if (count > 2) fail(`[callouts] ${page.rel} has ${count} callouts (max 2)`);
}

// 4. Reachability --------------------------------------------------------------

const config = readFileSync(join(DOCS, ".vitepress/config.ts"), "utf8");
const linked = new Set([...config.matchAll(/link: "(\/[^"]*)"/g)].map((m) => m[1]));
for (const page of pages) {
  const route = `/${page.rel.replace(/\.md$/, "").replace(/(^|\/)index$/, "$1")}`;
  if (route === "/") continue;
  if (!linked.has(route)) fail(`[orphan] ${page.rel} (${route}) is not linked from nav or sidebar`);
}

// 5. Next steps ----------------------------------------------------------------

const NARRATIVE =
  /^(guide\/|cookbook\/(?!index)|ergo\/|best-practices\/|getting-started|transaction-building|token-burning|wallet-interaction)/;
for (const page of pages) {
  if (!NARRATIVE.test(page.rel)) continue;
  if (!page.lines.some((line) => /^## Next Steps\s*$/.test(line))) {
    fail(`[next-steps] ${page.rel} has no "## Next Steps" section`);
  }
}

// 6. API signature members -----------------------------------------------------
//
// Signature blocks on API pages are written by hand. Every member name they
// declare (and every `name(` in the first column of an API table) must exist in
// the SDK source, so the reference can't describe methods that don't exist.

function readSources(dir: string): string {
  let text = "";
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!/^(_|node_modules|dist)/.test(entry.name)) text += readSources(path);
    } else if (entry.name.endsWith(".ts") && !/\.(spec|test-d|bench)\.ts$/.test(entry.name)) {
      text += readFileSync(path, "utf8");
    }
  }
  return text;
}

const sdkSource = ["packages", "plugins"]
  .flatMap((group) => readdirSync(join(ROOT, group)).map((name) => join(ROOT, group, name, "src")))
  .filter((dir) => {
    try {
      return readdirSync(dir).length > 0;
    } catch {
      return false;
    }
  })
  .map(readSources)
  .join("\n");

const KEYWORDS = new Set([
  "constructor",
  "function",
  "const",
  "class",
  "type",
  "interface",
  "return",
  "if",
  "new"
]);
const MEMBER = /^\s*(?:static\s+|readonly\s+|abstract\s+|get\s+)*([A-Za-z_$][\w$]*)\??\s*[(<:]/;
let memberCount = 0;
for (const page of pages.filter((p) => p.rel.startsWith("api/"))) {
  const names = new Map<string, number>(); // name -> line
  for (const block of extractBlocks(page).filter((b) => b.signature)) {
    for (const [i, line] of block.code.entries()) {
      if (/^\s*\/\//.test(line)) continue;
      const name = MEMBER.exec(line)?.[1];
      if (name && !KEYWORDS.has(name)) names.set(name, block.start + i + 1);
    }
  }
  for (const [i, line] of page.lines.entries()) {
    const name = /^\| `([A-Za-z_$][\w$.]*)\(/.exec(line)?.[1]?.split(".").pop();
    if (name) names.set(name, i + 1);
  }
  for (const [name, line] of names) {
    memberCount++;
    if (!new RegExp(`\\b${name.replace(/[$]/g, "\\$&")}\\b`).test(sdkSource)) {
      fail(`[signatures] ${page.rel}:${line} '${name}' doesn't appear in the SDK source`);
    }
  }
}

// Report -----------------------------------------------------------------------

console.info(
  `Type-checked ${checked} code blocks (${skipped} opted out with ${SKIP_MARKER}, ${signatures} API signature blocks not checked).`
);
console.info(
  `Checked API coverage for ${exportCount} exports across ${Object.keys(ENTRIES).length} entry points.`
);
console.info(`Checked ${memberCount} member names in API signatures against the SDK source.`);
console.info(`Checked callouts, reachability, and next steps on ${pages.length} pages.`);
if (failures.length) {
  console.error(`\n${failures.length} problem(s):\n${failures.map((f) => `  - ${f}`).join("\n")}`);
  process.exit(1);
}
console.info("All documentation checks passed.");
