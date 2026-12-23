// Publishes the docs in a form AI assistants can read. Runs at the end of `pnpm docs:build`:
//
// - `<page>.md`: every page as plain Markdown, next to its HTML version
// - `llms.txt`: rules for agents and an index of the Markdown pages (https://llmstxt.org)
// - `llms-full.txt`: every page in a single file
//
// The build fails if a page can't be represented, so these files can't silently go stale.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

export type SidebarItem = { text?: string; link?: string; items?: SidebarItem[] };

export type LlmsOptions = {
  srcDir: string;
  outDir: string;
  /** Source paths of the published pages, relative to `srcDir`. */
  pages: string[];
  /** Absolute URL of the site, with a trailing slash. */
  siteUrl: string;
  title: string;
  description: string;
  /** Sections of the index, in order. */
  sidebar: SidebarItem[];
};

type Page = { title: string; url: string; description: string; content: string };
type FlowBox = { title: string; value: string; note?: string };

const HOME = "index.md";
const RULES_PAGE = "guide/ai-assistants.md";
const RULES_HEADING = "## Rules for Agents";

/** `/ergo/` -> `ergo/index.md`, `/guide/tokens` -> `guide/tokens.md` */
function routeToFile(route: string): string {
  const path = route.slice(1);
  return path === "" || path.endsWith("/") ? `${path}index.md` : `${path}.md`;
}

/** The URL of a page's Markdown version. The home page has none; `llms.txt` stands in for it. */
export function markdownUrl(file: string, siteUrl: string): string {
  return siteUrl + (file === HOME ? "llms.txt" : file);
}

function splitFrontmatter(source: string): { description?: string; body: string } {
  const match = /^---\n([\s\S]*?)\n---\n/.exec(source);
  if (!match) return { body: source };
  // Descriptions are double-quoted, so they can be read as JSON strings.
  const description = /^description: (".+")$/m.exec(match[1])?.[1];
  return {
    description: description && JSON.parse(description),
    body: source.slice(match[0].length)
  };
}

/** Drops VitePress line markers, and turns `[!code ++]` / `[!code --]` blocks into diffs. */
function renderFence(fence: string[]): string[] {
  const isDiff = fence.some((line) => /\[!code (\+\+|--)\]/.test(line));
  const clean = (line: string) => line.replace(/\s*\/\/ \[!code [^\]]*\]/, "");
  if (!isDiff) return fence.map(clean);

  const body = fence.slice(1, -1).map((line) => {
    const marker = /\[!code (\+\+|--)\]/.exec(line)?.[1];
    return `${marker ? marker[0] : " "}${clean(line)}`;
  });
  return ["```diff", ...body, "```"];
}

function renderComponent(tag: string, file: string): string[] {
  const name = /^<(\w+)/.exec(tag)?.[1];
  // The dependency layers are also described in the text around the diagram.
  if (name === "PackageLayers") return [];
  if (name === "TransactionFlow") {
    const boxes = (prop: string): FlowBox[] => {
      const json = new RegExp(`:${prop}='([^']*)'`).exec(tag)?.[1];
      if (!json) throw new Error(`[llms] ${file}: <TransactionFlow> has no ${prop}`);
      return JSON.parse(json);
    };
    const list = (prop: string) =>
      boxes(prop).map((b) => `  - ${b.title}: ${b.value}${b.note ? ` (${b.note})` : ""}`);
    const caption = /\scaption="([^"]*)"/.exec(tag)?.[1];
    return [
      ...(caption ? [caption, ""] : []),
      "- Consumed:",
      ...list("inputs"),
      "- Created:",
      ...list("outputs")
    ];
  }
  throw new Error(`[llms] ${file}: add a text version of <${name}> to renderComponent()`);
}

/** Converts VitePress Markdown to plain Markdown. */
export function toPlainMarkdown(body: string, file: string, siteUrl: string): string {
  const lines = body.split("\n");
  const out: string[] = [];
  const containers: ("callout" | "group")[] = [];
  const push = (...added: string[]) => {
    const quoted = containers.includes("callout");
    out.push(...added.map((line) => (quoted ? `> ${line}`.trimEnd() : line)));
  };
  const readUntil = (start: number, isEnd: (line: string) => boolean) => {
    const end = lines.findIndex((line, i) => i >= start && isEnd(line));
    if (end < 0) throw new Error(`[llms] ${file}: unclosed block "${lines[start]}"`);
    return end;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*```/.test(line)) {
      const end = readUntil(i + 1, (l) => /^\s*```\s*$/.test(l));
      push(...renderFence(lines.slice(i, end + 1)));
      i = end;
    } else if (/^<[A-Z]/.test(line)) {
      const end = readUntil(i, (l) => /\/>\s*$/.test(l));
      push(...renderComponent(lines.slice(i, end + 1).join("\n"), file));
      i = end;
    } else if (/^:::\s*$/.test(line)) {
      containers.pop();
    } else if (line.startsWith(":::")) {
      const [, type, title] = /^:::\s*([\w-]+)\s*(.*)$/.exec(line) ?? [];
      containers.push(type === "code-group" ? "group" : "callout");
      if (type !== "code-group") {
        push(`**${type.toUpperCase()}${title ? `: ${title}` : ""}**`, "");
      }
    } else if (!/^<!--.*-->$/.test(line)) {
      push(
        line.replace(
          /\]\((\/[^)#\s]*)(#[^)\s]*)?\)/g,
          (_, route: string, hash = "") => `](${markdownUrl(routeToFile(route), siteUrl)}${hash})`
        )
      );
    }
  }
  return `${out
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()}\n`;
}

function readPage(file: string, options: LlmsOptions): Page {
  const source = readFileSync(join(options.srcDir, file), "utf8");
  const { description, body } = splitFrontmatter(source);
  const content = toPlainMarkdown(body, file, options.siteUrl);
  const title = /^# (.+)$/m.exec(content)?.[1];
  if (!title) throw new Error(`[llms] ${file} has no title`);
  if (!description) {
    throw new Error(`[llms] ${file}: add a double-quoted "description" to its frontmatter`);
  }
  return {
    title,
    url: markdownUrl(file, options.siteUrl),
    description,
    content
  };
}

function extractRules(page: Page): string {
  const rules = page.content.split(`\n${RULES_HEADING}\n`)[1]?.split("\n## ")[0].trim();
  if (!rules) throw new Error(`[llms] ${RULES_PAGE} has no "${RULES_HEADING}" section`);
  return rules;
}

export function generateLlmsFiles(options: LlmsOptions): void {
  const pages = new Map<string, Page>();
  const index: string[] = [];
  for (const section of options.sidebar) {
    index.push(`## ${section.text}`, "");
    for (const { link } of section.items ?? [section]) {
      if (!link) continue;
      const file = routeToFile(link);
      const page = readPage(file, options);
      pages.set(file, page);
      index.push(`- [${page.title}](${page.url}): ${page.description}`);
    }
    index.push("");
  }

  const missing = options.pages.filter((file) => file !== HOME && !pages.has(file));
  if (missing.length) throw new Error(`[llms] not in the sidebar: ${missing.join(", ")}`);

  const rulesPage = pages.get(RULES_PAGE);
  if (!rulesPage) throw new Error(`[llms] ${RULES_PAGE} is not in the sidebar`);

  const write = (file: string, content: string) => {
    const path = join(options.outDir, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  };

  for (const [file, page] of pages) write(file, page.content);

  const header = `# ${options.title}\n\n> ${options.description}\n`;
  write(
    "llms.txt",
    [
      header,
      `Every page below is plain Markdown. All of them in one file: ${options.siteUrl}llms-full.txt`,
      "",
      RULES_HEADING,
      "",
      extractRules(rulesPage),
      "",
      ...index
    ].join("\n")
  );
  write(
    "llms-full.txt",
    [header, ...[...pages.values()].map((p) => `---\n\nSource: ${p.url}\n\n${p.content}`)].join(
      "\n"
    )
  );
}
