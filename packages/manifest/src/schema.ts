// packages/manifest/src/schema.ts - zod contract for components.json.
// The win32 PSD1 mirror is GENERATED from this (gen-psd1.ts) - edit JSON only.
import { z } from "zod";

export const FormatProbe = z.enum(["untested", "passed", "failed"]);

export const McpSpec = z.object({
  command: z.array(z.string()).min(1),
  env: z.record(z.string(), z.string()).optional(),
});

export const InstallerSpec = z.object({
  type: z.enum(["winget", "choco", "uvscript", "ffmpegzip"]),
  id: z.string().optional(),
});

export const VerifySpec = z.object({
  exe: z.string(),
  args: z.array(z.string()),
});

const BaseComponent = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  kind: z.string().min(1),
  mcp: McpSpec.optional(),
});

export const CoreComponent = BaseComponent.extend({
  kind: z.enum(["tool", "npm", "opencode"]),
  verifyArgs: z.string().optional(),
  installers: z.array(InstallerSpec).optional(),
  pkg: z.string().optional(),
  setupArgs: z.array(z.string()).optional(),
});

export const OptionalComponent = BaseComponent.extend({
  kind: z.enum(["opencode", "speech", "npm", "uvx", "docker", "desktop", "ocproxy", "claudedriver", "codexdriver"]),
  pkg: z.string().optional(),
  setupArgs: z.array(z.string()).optional(),
  verify: VerifySpec.optional(),
  image: z.string().optional(),
  container: z.string().optional(),
  port: z.string().optional(),
  volume: z.string().optional(),
  dockerWinget: z.string().optional(),
  url: z.string().optional(),
  sourceRepo: z.string().optional(),
  localTag: z.string().optional(),
  note: z.string().optional(),
  default: z.boolean().optional(),
  recommend: z.string().optional(), // lane hint: "default" | "alternative"
});

export const AppItem = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  kind: z.enum([
    "occli", "nsis", "npm-uninstall", "uv-cache", "paths",
    "docker-remove", "winget-uninstall", "uv-remove", "ocproxy", "claudedriver", "codexdriver",
  ]),
  pkg: z.string().optional(),
  checkCmd: z.string().optional(),
  regMatch: z.string().optional(),
  paths: z.array(z.string()).optional(),
  container: z.string().optional(),
  volume: z.string().optional(),
  winget: z.string().optional(),
  match: z.string().optional(),
  procMatch: z.string().optional(),
  dir: z.string().optional(),
  dataPaths: z.array(z.string()).optional(), // user data - only removed when explicitly chosen
  confirm: z.boolean().optional(),
});

export const DataItem = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  kind: z.literal("paths"),
  paths: z.array(z.string()).min(1),
});

export const PlatformGates = z.record(z.string(), z.array(z.string()));

export const ManifestSchema = z
  .object({
    core: z.array(CoreComponent),
    optional: z.array(OptionalComponent),
    apps: z.array(AppItem),
    data: z.array(DataItem),
    _meta: z
      .object({
        canonical: z.boolean(),
        psd1Mirror: z.string().optional(), // retired with the win32 edition
        note: z.string().optional(),
        platforms: PlatformGates,
        lanes: z.record(z.string(), z.string()).optional(),
      })
      .optional(),
  })
  .superRefine((m, ctx) => {
    // ids must be unique WITHIN a section only: cross-section duplication is by design
    // (cuthol installs from core AND uninstalls from apps)
    for (const section of ["core", "optional", "apps", "data"] as const) {
      const seen = new Set<string>();
      for (const item of m[section]) {
        if (seen.has(item.id)) {
          ctx.addIssue({
            code: "custom",
            message: `duplicate id '${item.id}' within ${section}`,
          });
        } else {
          seen.add(item.id);
        }
      }
    }
  });

export type Manifest = z.infer<typeof ManifestSchema>;
export type Component = CoreComponent | OptionalComponent;
export type UninstallItem = AppItem | DataItem;

// Platform gates: kinds marked win32-only are skipped by the portable engine.
export const WIN32_ONLY_KINDS = new Set([
  "winget", "nsis", "occli", "desktop",
  "winget-uninstall", "uv-remove",
]);

export function isPortableKind(kind: string): boolean {
  return !WIN32_ONLY_KINDS.has(kind);
}
