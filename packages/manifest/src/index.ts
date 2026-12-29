// packages/manifest/src/index.ts - public surface of the manifest package.
export { ManifestSchema, isPortableKind, WIN32_ONLY_KINDS } from "./schema";
export type { Manifest, Component, UninstallItem } from "./schema";
export { loadManifest, manifestSummary } from "./validate";
