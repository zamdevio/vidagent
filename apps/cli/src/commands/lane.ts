// apps/cli/src/commands/lane.ts - interactive brain-lane picker.
// Presents the presets with full detail, returns the chosen preset.
import { LANES, type LanePreset } from "../../../../packages/core/src/index";
import * as clack from "@clack/prompts";
import { section, row, fmt, isTTY, msg } from "../ui";

export async function pickLane(): Promise<LanePreset | null> {
  section("brain lane");
  for (const l of LANES) {
    const badge = l.badge ? fmt.green(` (${l.badge})`) : "";
    row("info", l.id, `${l.name}${badge}`);
    for (const d of l.detail) console.log(`       ${fmt.dim(d)}`);
  }
  if (!isTTY()) {
    msg.info("non-interactive: use --lane a|b-claude|b-codex|b-both");
    return null;
  }
  const r = await clack.select({
    message: "Pick the brain lane that fits you",
    options: LANES.map((l) => ({
      value: l.id,
      label: l.name + (l.badge ? ` (${l.badge})` : ""),
      hint: l.summary,
    })),
  });
  if (clack.isCancel(r)) {
    clack.cancel("cancelled — nothing installed");
    process.exit(0);  // ctrl+C / esc on the lane picker = stop, never continue
  }
  return LANES.find((l) => l.id === r) ?? null;
}

// ids a preset needs (components from the manifest, mapped by the installer)
export function presetComponents(p: LanePreset): string[] {
  return p.components;
}
