// packages/manifest/src/validate.ts - load + validate components.json.
// Returns the parsed manifest or exits with a readable error report.
import bundledManifest from "../components.json";
import { ManifestSchema, type Manifest, isPortableKind } from "./schema";

// The manifest is bundled into the single-file CLI binary at build time, so
// standalone/compiled binaries work on every OS without a repo checkout.
export function loadManifest(): Manifest {
  const raw: unknown = bundledManifest;
  const result = ManifestSchema.safeParse(raw);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `  - ${i.path.join(".") || "(root)"}: ${i.message}`)
      .join("\n");
    throw new Error(`manifest contract violated:\n${issues}`);
  }
  return result.data;
}

export function manifestSummary(m: Manifest): string[] {
  const lines: string[] = [];
  for (const section of ["core", "optional", "apps", "data"] as const) {
    const items = m[section];
    const tags = items
      .map((c) => {
        const gate = isPortableKind((c as { kind: string }).kind)
          ? ""
          : " [win32-only]";
        return `${(c as { id: string }).id}${gate}`;
      })
      .join(", ");
    lines.push(`  ${section} (${items.length}): ${tags}`);
  }
  return lines;
}

if (import.meta.main) {
  try {
    const m = loadManifest();
    console.log("manifest contract: OK");
    for (const line of manifestSummary(m)) console.log(line);
  } catch (e) {
    console.error((e as Error).message);
    process.exit(1);
  }
}
