// apps/cli/src/engine/plan.test.ts - planner matrix, no real OS needed.
import { describe, test, expect } from "bun:test";
import { loadManifest } from "../../../../packages/manifest/src/index";
import { buildInstallPlan, planToText } from "./plan";

const manifest = loadManifest();

describe("install planner (portable engine)", () => {
  test("linux plan: node first, npm tools get npm-install", () => {
    const plan = buildInstallPlan(manifest, {
      platform: "linux",
      selected: ["node", "cuthol", "agentcut"],
    });
    expect(plan.steps[0].id).toBe("node");
    const npmSteps = plan.steps.filter((s) => s.actions.some((a) => a.type === "npm-install"));
    expect(npmSteps.map((s) => s.id).sort()).toEqual(["agentcut", "cuthol"]);
  });

  test("uvx kinds produce no install actions but pull uv as a dependency", () => {
    const plan = buildInstallPlan(manifest, { platform: "linux", selected: ["kinocut"] });
    expect(plan.steps[0].id).toBe("uv"); // dependency first
    const kino = plan.steps.find((s) => s.id === "kinocut")!;
    expect(kino.actions.length).toBe(0); // runtime-fetched by uv
  });

  test("docker kind plans a docker-run", () => {
    const plan = buildInstallPlan(manifest, { platform: "linux", selected: ["yabbe"] });
    expect(plan.steps[0].actions.some((a) => a.type === "docker-run")).toBe(true);
  });

  test("win32-only kinds are skipped with a reason", () => {
    const plan = buildInstallPlan(manifest, { platform: "linux", selected: ["desktop"] });
    expect(plan.steps.length).toBe(0);
    expect(plan.skipped[0].reason).toContain("no portable installer");
  });

  test("darwin: ffmpeg and node pick brew", () => {
    const plan = buildInstallPlan(manifest, { platform: "darwin", selected: ["node"] });
    expect(plan.steps[0].actions[0].type).toBe("brew");
    const ff = buildInstallPlan(manifest, { platform: "darwin", selected: ["ffmpeg"] });
    // ffmpeg is core: planner handles core tools referenced via selected too
    expect(ff.steps.some((s) => s.actions.some((a) => a.type === "brew" && a.pkg === "ffmpeg"))).toBe(true);
  });

  test("no selection = full installable set, win32-only excluded on linux", () => {
    const plan = buildInstallPlan(manifest, { platform: "linux" });
    const ids = plan.steps.map((s) => s.id);
    expect(ids).not.toContain("desktop");
    expect(plan.skipped.some((s) => s.id === "desktop")).toBe(true);
    expect(ids).toContain("cuthol");
  });

  test("win32: winget core tools, PowerShell scripts, npm opencode, node dependency", () => {
    const node = buildInstallPlan(manifest, { platform: "win32", selected: ["node"] });
    expect(node.steps[0].actions[0].type).toBe("winget");
    const uv = buildInstallPlan(manifest, { platform: "win32", selected: ["uv"] });
    expect(uv.steps[0].actions[0].url).toMatch(/\.ps1$/);
    const ocp = buildInstallPlan(manifest, { platform: "win32", selected: ["ocproxy"] });
    expect(ocp.steps[0].actions[0].url).toMatch(/ocproxy.*install\.ps1$/);
    const oc = buildInstallPlan(manifest, { platform: "win32", selected: ["opencode"] });
    expect(oc.steps.map((s) => s.id)).toContain("node");
    expect(oc.steps.find((s) => s.id === "opencode")!.actions[0].type).toBe("npm-install");
  });

  test("explicit npm tool selection pulls node on linux too", () => {
    const plan = buildInstallPlan(manifest, { platform: "linux", selected: ["cuthol"] });
    expect(plan.steps.map((s) => s.id)).toContain("node");
  });

  test("tts extension plans an extension action and pulls uv", () => {
    const plan = buildInstallPlan(manifest, { platform: "linux", selected: ["tts"] });
    expect(plan.steps.map((s) => s.id)).toContain("uv");
    const tts = plan.steps.find((s) => s.id === "tts")!;
    expect(tts.actions.some((a) => a.type === "extension")).toBe(true);
  });

  test("every lane preset includes the tts extension", async () => {
    const { LANES } = await import("../../../../packages/core/src/lane");
    for (const lane of LANES) expect(lane.components).toContain("tts");
  });

  test("planToText renders a readable dry-run", () => {
    const plan = buildInstallPlan(manifest, { platform: "linux", selected: ["node", "cuthol"] });
    const t = planToText(plan);
    expect(t).toContain("npm i -g cuthol");
    expect(t).toContain("sudo apt install -y nodejs");
  });
});
