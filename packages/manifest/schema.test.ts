// packages/manifest/schema.test.ts - the manifest contract, enforced.
import { describe, test, expect } from "bun:test";
import { ManifestSchema, isPortableKind, WIN32_ONLY_KINDS } from "./src/schema";
import manifest from "./components.json";

const asManifest = manifest as unknown;

describe("components.json contract", () => {
  test("the shipped manifest validates", () => {
    const r = ManifestSchema.safeParse(asManifest);
    if (!r.success) console.error(r.error.issues);
    expect(r.success).toBe(true);
  });

  test("ids are unique within each section", () => {
    const m = ManifestSchema.parse(asManifest);
    for (const section of ["core", "optional", "apps", "data"] as const) {
      const ids = (m as never as Record<string, Array<{ id: string }>>)[section].map(
        (i) => i.id
      );
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  test("core kinds are the portable set", () => {
    const m = ManifestSchema.parse(asManifest);
    for (const c of m.core) expect(isPortableKind(c.kind)).toBe(true);
  });

  test("every optional component with mcp has a non-empty command", () => {
    const m = ManifestSchema.parse(asManifest);
    for (const c of m.optional) {
      if ("mcp" in c && c.mcp) expect(c.mcp.command.length).toBeGreaterThan(0);
    }
  });

  test("win32-only kinds are gated", () => {
    expect(isPortableKind("winget")).toBe(false);
    expect(isPortableKind("nsis")).toBe(false);
    expect(isPortableKind("desktop")).toBe(false);
    expect(isPortableKind("npm")).toBe(true);
    expect(isPortableKind("uvx")).toBe(true);
    expect(WIN32_ONLY_KINDS.size).toBeGreaterThan(0);
  });

  test("rejects malformed manifests", () => {
    expect(ManifestSchema.safeParse({}).success).toBe(false);
    expect(
      ManifestSchema.safeParse({ core: [{ id: "x" }], optional: [], apps: [], data: [] })
        .success
    ).toBe(false);
    // duplicate id WITHIN one section is a contract violation
    const dup = ManifestSchema.safeParse({
      core: [
        { id: "dup", label: "a", kind: "tool", installers: [] },
        { id: "dup", label: "b", kind: "npm", pkg: "x" },
      ],
      optional: [],
      apps: [],
      data: [],
    });
    expect(dup.success).toBe(false);
  });
});
