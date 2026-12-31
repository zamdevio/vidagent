// apps/cli/src/commands/launch.ts - zero-mutation launchers: `vidagent claude`
// and `vidagent codex` run the agent CLI with vidagent's ocproxy env + fresh
// model catalog via CLI flags / --settings, without editing user config files.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { homedir } from "node:os";
import { msg } from "../ui";
import { MANAGED_DIR, readManaged } from "../engine/config";
import * as ocx from "../engine/ocproxy";
import {
  claudeModelPicker,
  codexCatalogPath,
  codexModelCatalog,
  readCodexModel,
} from "../engine/drivers";

const PORT = 7410;

function readClaudeModel(): string | null {
  try {
    const p = join(homedir(), ".claude", "settings.json");
    if (!existsSync(p)) return null;
    const cfg = JSON.parse(readFileSync(p, "utf8")) as { model?: string };
    return typeof cfg.model === "string" ? cfg.model : null;
  } catch {
    return null;
  }
}

async function runChild(cmd: string, args: string[], env: Record<string, string | undefined>): Promise<void> {
  try {
    const proc = Bun.spawn([cmd, ...args], { stdio: ["inherit", "inherit", "inherit"], env });
    const code = await proc.exited;
    process.exit(code);
  } catch (e) {
    msg.fail(`could not launch '${cmd}': ${(e as Error).message}`);
    msg.info(`install it or check that it is on PATH`);
  }
}

export async function launchCommand(agent: "claude" | "codex", args: string[]): Promise<void> {
  const managed = readManaged().managedEnv ?? {};
  const secret = agent === "claude" ? managed.ANTHROPIC_AUTH_TOKEN : managed.OCPROXY_API_KEY;
  if (!secret) {
    msg.fail(`no ${agent} token wired - run: vidagent wire ${agent}`);
    return;
  }
  if (!ocx.ocproxyInstalled()) {
    msg.fail("ocproxy not installed - run: vidagent install --id ocproxy --yes");
    return;
  }
  if (!ocx.ensureService()) return;

  const entries = await ocx.fetchProxyModels(PORT, secret);
  if (!entries.length) {
    msg.fail("could not read models from ocproxy - token invalid or hub unhealthy; re-run: vidagent wire " + agent);
    return;
  }
  const primary = entries[0]?.upstream ?? "Venice";

  if (agent === "codex") {
    const primaryEntries = entries.filter((e) => (e.upstream || primary) === primary);
    const catalog = codexModelCatalog(primaryEntries, primary);
    const catPath = codexCatalogPath();
    mkdirSync(dirname(catPath), { recursive: true });
    if (!existsSync(catPath) || readFileSync(catPath, "utf8") !== catalog) {
      writeFileSync(catPath, catalog);
    }
    const slugs = new Set(primaryEntries.map((e) => `${e.upstream || primary}/${e.id}`));
    const current = readCodexModel();
    const model = current && slugs.has(current)
      ? current
      : `${primaryEntries[0]!.upstream || primary}/${primaryEntries[0]!.id}`;
    const flags = [
      "-c", `model_provider=${JSON.stringify("ocproxy")}`,
      "-c", `model=${JSON.stringify(model)}`,
      "-c", `model_catalog_json=${JSON.stringify(catPath)}`,
      "-c", `model_providers.ocproxy.name=${JSON.stringify("ocproxy")}`,
      "-c", `model_providers.ocproxy.base_url=${JSON.stringify(`http://127.0.0.1:${PORT}/v1`)}`,
      "-c", `model_providers.ocproxy.env_key=${JSON.stringify("OCPROXY_API_KEY")}`,
    ];
    await runChild("codex", [...flags, ...args], { ...process.env, OCPROXY_API_KEY: secret });
    return;
  }

  const picker = claudeModelPicker(entries, primary);
  const ids = new Set(picker.options.map((o) => o.model));
  const current = readClaudeModel();
  const model = current && ids.has(current) ? current : picker.options[0]?.model;
  const settings = {
    env: {
      ANTHROPIC_BASE_URL: `http://127.0.0.1:${PORT}/anthropic`,
      ANTHROPIC_AUTH_TOKEN: secret,
      CLAUDE_CODE_ENABLE_GATEWAY_MODEL_DISCOVERY: "1",
    },
    ...(model ? { model } : {}),
    modelPicker: picker,
  };
  const settingsPath = join(MANAGED_DIR(), "claude-session-settings.json");
  mkdirSync(MANAGED_DIR(), { recursive: true });
  writeFileSync(settingsPath, JSON.stringify(settings, null, 2) + "\n");
  const env = {
    ...process.env,
    ANTHROPIC_BASE_URL: settings.env.ANTHROPIC_BASE_URL,
    ANTHROPIC_AUTH_TOKEN: secret,
    CLAUDE_CODE_ENABLE_GATEWAY_MODEL_DISCOVERY: "1",
  };
  await runChild("claude", ["--settings", settingsPath, ...args], env);
}
