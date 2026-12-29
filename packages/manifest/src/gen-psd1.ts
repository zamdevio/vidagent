// packages/manifest/src/gen-psd1.ts - generates the win32 PSD1 mirror from the
// canonical components.json. Run: bun run packages/manifest/src/gen-psd1.ts
// The output is build art: do NOT hand-edit platforms/win32/config/components.psd1.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const PKG_DIR = join(dirname(fileURLToPath(import.meta.url)), "..");
const ROOT = join(PKG_DIR, "..", "..");
const JSON_PATH = join(PKG_DIR, "components.json");
const PSD1_PATH = join(ROOT, "platforms", "win32", "config", "components.psd1");

function psString(v: string): string {
  return `'${v.replace(/'/g, "''")}'`;
}

function psValue(v: unknown, indent: number): string {
  const pad = "    ".repeat(indent);
  if (v === null || v === undefined) return "$null";
  if (typeof v === "boolean") return v ? "$true" : "$false";
  if (typeof v === "number") return String(v);
  if (typeof v === "string") return psString(v);
  if (Array.isArray(v)) {
    if (v.length === 0) return "@()";
    const items = v.map((x) => `${pad}    ${psValue(x, indent + 1)}`);
    return `@(\n${items.join(",\n")}\n${pad})`;
  }
  if (typeof v === "object") {
    const entries = Object.entries(v as Record<string, unknown>).map(
      ([k, val]) => `${pad}    ${k} = ${psValue(val, indent + 1)}`
    );
    return `@{\n${entries.join("\n")}\n${pad}}`;
  }
  throw new Error(`unsupported type: ${typeof v}`);
}

function psHashTable(entries: Array<[string, unknown]>, indent: number): string {
  const pad = "    ".repeat(indent);
  const lines = entries.map(([k, val]) => `${pad}    ${k} = ${psValue(val, indent + 1)}`);
  return `@{\n${lines.join("\n")}\n${pad}}`;
}

const manifest = JSON.parse(readFileSync(JSON_PATH, "utf8")) as Record<string, unknown>;

const sections: Array<[string, unknown[]]> = [
  ["core", manifest.core as unknown[]],
  ["optional", manifest.optional as unknown[]],
  ["apps", manifest.apps as unknown[]],
  ["data", manifest.data as unknown[]],
];

let out = `# GENERATED from packages/manifest/components.json - do not hand-edit.
# Regenerate: bun run manifest:gen
@{\n`;
for (const [name, items] of sections) {
  out += `    ${name} = @(\n`;
  for (const item of items) {
    const entries = Object.entries(item as Record<string, unknown>).filter(
      ([k]) => !k.startsWith("_")
    );
    out += `        ${psHashTable(entries, 2)}\n`;
  }
  out += `    )\n`;
}
out += `}\n`;

mkdirSync(dirname(PSD1_PATH), { recursive: true });
writeFileSync(PSD1_PATH, out, "utf8");
console.log(`generated ${PSD1_PATH} (${out.length} bytes) from components.json`);
