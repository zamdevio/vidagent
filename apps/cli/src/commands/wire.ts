// apps/cli/src/commands/wire.ts - lane-B driver wiring: mint ocproxy client tokens,
// write driver env/config, persist env for terminals. `vidagent wire claude|codex`.
import { existsSync, readFileSync } from "node:fs";
import { readCodexBaseUrls } from "../engine/drivers";
import { section, row, msg, footer, fmt, askConfirm, isTTY, askLine } from "../ui";
import { VERSION } from "../version";
import { setManagedEnv, activateShellEnv, ensureFishSource, readManaged } from "../engine/config";
import * as ocx from "../engine/ocproxy";
import { claudeDriverPlan, codexDriverPlan, codexConfigPath, codexModelCatalog, claudeSettingsPath, claudeSettingsMerge, applyClaudeSettings, readCodexModel, applyDriverFiles } from "../engine/drivers";
import { laneById } from "../../../../packages/core/src/index";
import { ensureAgent, type AgentId } from "../engine/agents";
import { wireAgent, installedMcpComponents } from "../engine/agent-setup";



export async function wireCommand(args: string[]): Promise<void> {
  const t0 = performance.now();
  const yes = args.includes("--yes");
  const flagsYes = yes;
  const driver = args.find((a) => ["claude", "codex", "ask"].includes(a)) ?? (isTTY() ? "ask" : null);
  if (!driver || !["claude", "codex", "ask"].includes(driver)) {
    msg.fail("usage: vidagent wire <claude|codex>");
    return;
  }

  section(`wire ${driver} → ocproxy (lane B)`);

  // 1. ocproxy present + service up
  if (!ocx.ocproxyInstalled()) {
    msg.fail("ocproxy not installed - run 'vidagent install --id ocproxy --yes' first");
    return;
  }
  if (!ocx.ensureService()) return;
  const port = ocx.configuredPort();

  // 1b. ensure the agent CLI exists before touching its skills/MCP/config
  if (driver === "claude" || driver === "codex") {
    const ensured = await ensureAgent(driver as AgentId, { yes: flagsYes });
    if (!ensured.ok) {
      msg.fail(ensured.error ?? `${driver} CLI not available`);
      return;
    }
    if (ensured.installed) row("ok", "agent", `${driver} CLI installed`);
  }

  // 2. enabled upstreams to route through (comma-separated or repeated --upstream)
  const rawUpstreams: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a.startsWith("--upstream=")) {
      rawUpstreams.push(...a.slice("--upstream=".length).split(","));
    } else if (a === "--upstream" && args[i + 1] !== undefined) {
      rawUpstreams.push(...args[++i].split(","));
    }
  }
  const ups = ocx.enabledUpstreams();
  const canonical = (name: string) => {
    const n = name.trim();
    if (!n) return undefined;
    return ups.find((u) => u === n) ?? ups.find((u) => u.toLowerCase() === n.toLowerCase());
  };
  let upstreams: string[] = [];
  for (const raw of rawUpstreams) {
    const name = canonical(raw);
    if (!name) {
      msg.fail(`unknown or disabled upstream '${raw.trim()}' (enabled: ${ups.join(", ") || "none"})`);
      return;
    }
    if (!upstreams.includes(name)) upstreams.push(name);
  }
  if (!upstreams.length) {
    if (ups.length === 1) upstreams = [ups[0]];
    else if (ups.length > 1 && isTTY()) {
      console.log(`  ${fmt.dim("enabled upstreams:")} ${ups.join(", ")}`);
      const answer = await askLine("route through which upstream(s)? (comma-separated)", ups[0]);
      for (const raw of answer.split(",")) {
        const name = canonical(raw);
        if (name && !upstreams.includes(name)) upstreams.push(name);
      }
    } else if (ups.length > 1) {
      upstreams = [ups[0]];
    }
  }
  if (!upstreams.length) {
    // no upstreams: offer freeai creation
    msg.warn("no enabled upstream on the hub");
    const wantFreeai = isTTY()
      ? await askConfirm("Create a 'freeai' upstream now? (needs your freeai.com API key)")
      : false;
    if (!wantFreeai) {
      msg.info(`create one in the ocproxy dashboard (http://127.0.0.1:${port}) then re-run wire`);
      return;
    }
    const baseUrl = await promptValue("freeai base URL", "https://freeai.com/v1");
    const apiKey = await promptValue("freeai API key", "");
    if (!apiKey) {
      msg.fail("API key required");
      return;
    }
    const r = ocx.addUpstream("freeai", "openai", baseUrl, apiKey);
    if (!r.ok) {
      msg.fail(`upstream add failed: ${r.error}`);
      return;
    }
    upstreams = ["freeai"];
    row("ok", "upstream", "freeai created");
  }
  msg.info(`upstreams: ${upstreams.join(", ")}`);

  // 3. token: reuse/update in place (keeps the secret valid for open sessions)
  // unless --rotate is passed or the existing secret isn't stored locally.
  const tokenName = driver === "claude" ? "claude-studio" : "codex-studio";
  const rotate = args.includes("--rotate");
  const managedBefore = readManaged().managedEnv ?? {};
  const storedSecret = driver === "claude" ? managedBefore.ANTHROPIC_AUTH_TOKEN : managedBefore.OCPROXY_API_KEY;
  let rotated = false;
  let mint: ocx.MintResult;
  if (ocx.tokenExists(tokenName)) {
    if (!rotate && storedSecret) {
      const up = ocx.updateToken(tokenName, upstreams);
      if (!up.ok) {
        msg.fail(`token update failed: ${up.error ?? "unknown error"}`);
        return;
      }
      mint = { ok: true, secret: storedSecret };
      row("ok", "token", `${tokenName} updated in place (${upstreams.join(", ")}) — secret unchanged`);
    } else {
      const redo = flagsYes || (isTTY() ? await askConfirm(`token '${tokenName}' exists - rotate (remove + re-mint)?`) : true);
      if (!redo) {
        msg.info(`keeping existing token - nothing changed`);
        return;
      }
      if (!ocx.tokenRemove(tokenName)) {
        msg.fail(`could not remove '${tokenName}'`);
        return;
      }
      row("ok", "token", `${tokenName} removed`);
      mint = ocx.mintToken(tokenName, upstreams);
      rotated = true;
      if (!mint.ok) {
        msg.fail(mint.error ?? "token mint failed");
        return;
      }
      row("ok", "token", `${tokenName} minted (rotated — existing sessions need a restart)`);
    }
  } else {
    mint = ocx.mintToken(tokenName, upstreams);
    rotated = true;
    if (!mint.ok) {
      msg.fail(mint.error ?? "token mint failed");
      return;
    }
    row("ok", "token", `${tokenName} minted (shown once - saved to env/config now)`);
  }

  // 4. driver-specific wiring
  let env: Record<string, string>;
  let codexChanged = false;

  const primary = upstreams[0];

  if (driver === "claude") {
    const plan = claudeDriverPlan(port, mint.secret!);
    env = plan.env;
    applyDriverFiles(plan);
    // Generate ~/.claude/settings.json modelPicker from the token's catalog
    // (gateway discovery alone drops non-Anthropic model ids in /model).
    const entries = await ocx.fetchProxyModels(port, mint.secret!);
    if (entries.length) {
      try {
        const settingsPath = claudeSettingsPath();
        const existing = existsSync(settingsPath) ? readFileSync(settingsPath, "utf8") : null;
        const merged = claudeSettingsMerge(existing, entries, primary);
        if (merged.changed) {
          const applied = applyClaudeSettings(merged.content);
          row("ok", "models", `${entries.length} model(s) -> claude /model picker`);
          if (applied.backup) msg.info(`backup: ${applied.backup}`);
        } else {
          msg.info(`claude /model picker already in sync (${entries.length} models)`);
        }
      } catch (e) {
        msg.warn(`could not update ~/.claude/settings.json: ${(e as Error).message}`);
      }
    } else {
      msg.warn("could not read ocproxy model catalog - claude /model picker not updated");
    }
  } else {
    const allEntries = await ocx.fetchProxyModels(port, mint.secret!);
    // Codex speaks /v1/responses; FreeAI (and other chat-only upstreams) 404 there,
    // so the Codex catalog only lists the primary upstream's models while the
    // token can still carry extra providers for Claude/other clients.
    const entries = allEntries.filter((e) => (e.upstream || primary) === primary);
    const existingModel = readCodexModel();
    const slugs = new Set(entries.map((e) => `${e.upstream || primary}/${e.id}`));
    const fallbackModel = ocx.sampleModel(primary) ??
      (entries[0] ? `${entries[0].upstream || primary}/${entries[0].id}` : null);
    const model = existingModel && slugs.has(existingModel) ? existingModel : fallbackModel;
    if (!entries.length && model) entries.push({ id: model.slice(model.indexOf("/") + 1), upstream: primary });
    const catalog = entries.length ? codexModelCatalog(entries, primary) : undefined;
    if (model) msg.info(`codex model: ${model}`);
    if (entries.length) {
      const extra = upstreams.filter((u) => u !== primary);
      msg.info(`codex /model catalog: ${entries.length} model(s) from ${primary}` +
        (extra.length ? ` (token also allows ${extra.join(", ")}; FreeAI is chat-only for Codex)` : ""));
    }
    const plan = codexDriverPlan(port, mint.secret!, model ?? undefined, catalog);
    env = plan.env;
    if (plan.files.length) applyDriverFiles(plan);
    for (const n of plan.notes) msg.info(n);

    codexChanged = rotated || plan.files.length > 0;
  }
  setManagedEnv(env);
  const activation = activateShellEnv(readManaged().managedEnv ?? {}, { win32Setx: true });
  const fish = ensureFishSource();
  row("ok", "env", activation.sh);
  if (activation.rcUpdated) row("ok", "shell", `sourced from ${activation.rcUpdated}`);
  if (fish) row("ok", "fish", `sourced from ${fish}`);
  if (activation.setxCount) row("ok", "win32", `${activation.setxCount} var(s) via setx`);

  // 4b. existing users: install skills + MCP entries for this client too
  if (driver === "claude" || driver === "codex") {
    const res = wireAgent(driver as AgentId, { selected: installedMcpComponents() });
    row(res.ok ? "ok" : "fail", `${driver} agent`, `${res.skills ?? ""}${res.skills && res.mcp ? " · " : ""}${res.mcp ?? ""}`);
    if (res.backup) msg.info(`backup: ${res.backup}`);
    for (const err of res.errors) msg.warn(`${driver}: ${err}`);
    if (driver === "codex" && (res.mcp !== "already registered" || res.skills?.includes("updated"))) codexChanged = true;
  }

  // Restart the managed Codex app-server daemon after ALL config/catalog/MCP
  // changes so open/new TUIs pick up the fresh token, catalog and MCP roster.
  if (driver === "codex" && Bun.which("codex") && codexChanged) {
    const ver = Bun.spawnSync(["codex", "app-server", "daemon", "version"], { stdout: "pipe", stderr: "pipe" });
    if (ver.exitCode === 0 && String(ver.stdout).includes('"status":"running"')) {
      const restarted = Bun.spawnSync(["codex", "app-server", "daemon", "restart"], {
        env: { ...process.env, ...env },
        stdout: "pipe",
        stderr: "pipe",
      });
      if (restarted.exitCode === 0) row("ok", "daemon", "codex app-server restarted with fresh token/catalog");
      else msg.warn("codex daemon restart failed - run: codex app-server daemon restart");
    } else {
      msg.info("if Codex is already open: restart it so /model reloads");
    }
  } else if (driver === "codex" && !codexChanged) {
    msg.info("codex config/catalog/MCP already in sync - daemon restart not needed");
  }

  // 5. guidance (one restart line, then per-driver test hint)
  msg.info(`restart terminals (or: source ${activation.sh})`);
  if (driver === "claude") msg.info("test: open agentcut Studio - its chat box should detect 'claude' now");
  else msg.info(`test: codex config at ${codexConfigPath()} points at the hub`);

  footer([`${driver} wired → ${upstreams.join(", ")}`], performance.now() - t0);
}

async function promptValue(label: string, def: string): Promise<string> {
  if (!isTTY()) return def;
  process.stdout.write(`  ${label}${def ? fmt.dim(` [${def}]`) : ""}: `);
  const buf = await Bun.stdin.stream()[Symbol.asyncIterator]().next();
  const v = (buf.value ? new TextDecoder().decode(buf.value) : "").trim();
  return v || def;
}
