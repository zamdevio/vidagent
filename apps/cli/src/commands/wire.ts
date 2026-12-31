// apps/cli/src/commands/wire.ts - lane-B driver wiring: mint ocproxy client tokens,
// write driver env/config, persist env for terminals. `vidagent wire claude|codex`.
import { readCodexBaseUrls } from "../engine/drivers";
import { section, row, msg, footer, fmt, askConfirm, isTTY, askLine } from "../ui";
import { VERSION } from "../version";
import { setManagedEnv, activateShellEnv, ensureFishSource, readManaged } from "../engine/config";
import * as ocx from "../engine/ocproxy";
import { claudeDriverPlan, codexDriverPlan, codexConfigPath, codexModelCatalog, claudeSettingsConflicts, applyDriverFiles } from "../engine/drivers";
import { laneById } from "@vidagent/core";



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
      msg.info("create one in the ocproxy dashboard (http://127.0.0.1:7410) then re-run wire");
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

  // 3. mint client token (ocproxy generates the secret - shown once).
  // Re-wiring: the old token's secret can't be recovered (hash-only), so offer
  // remove + re-mint instead of failing.
  const tokenName = driver === "claude" ? "claude-studio" : "codex-studio";
  let mint = ocx.mintToken(tokenName, upstreams);
  if (!mint.ok && mint.exists) {
    const redo = flagsYes || (isTTY() ? await askConfirm(`token '${tokenName}' exists - remove and re-mint?`) : true);
    if (!redo) {
      msg.info(`keeping existing token - nothing changed (re-run to re-mint)`);
      return;
    }
    if (!ocx.tokenRemove(tokenName)) {
      msg.fail(`could not remove '${tokenName}'`);
      return;
    }
    row("ok", "token", `${tokenName} removed`);
    mint = ocx.mintToken(tokenName, upstreams);
    if (!mint.ok) {
      msg.fail(mint.error ?? "token mint failed");
      return;
    }
  } else if (!mint.ok) {
    msg.fail(mint.error ?? "token mint failed");
    return;
  }
  row("ok", "token", `${tokenName} minted (shown once - saved to env/config now)`);

  const port = 7410;
  // 4. driver-specific wiring
  let env: Record<string, string>;

  if (driver === "claude") {
    const plan = claudeDriverPlan(port, mint.secret!);
    env = plan.env;
    applyDriverFiles(plan);
    for (const c of claudeSettingsConflicts()) msg.warn(c);
    if (claudeSettingsConflicts().length) {
      msg.info("clean those keys (backup first) or run Claude with: vidagent claude (managed session)");
    }
  } else {
    const primary = upstreams[0];
    const model = ocx.sampleModel(primary);
    if (model) msg.info(`codex model: ${model}`);
    const entries = await ocx.fetchProxyModels(port, mint.secret!);
    if (!entries.length && model) entries.push({ id: model.slice(primary.length + 1), upstream: primary });
    const catalog = entries.length ? codexModelCatalog(entries, primary) : undefined;
    if (entries.length) msg.info(`codex /model catalog: ${entries.length} model(s) from ${upstreams.join(", ")}`);
    const plan = codexDriverPlan(port, mint.secret!, model ?? undefined, catalog);
    env = plan.env;
    if (plan.files.length) applyDriverFiles(plan);
    for (const n of plan.notes) msg.info(n);
    msg.info("if Codex is already open: restart it (or run 'codex app-server daemon restart') so /model reloads");
  }
  setManagedEnv(env);
  const activation = activateShellEnv(readManaged().managedEnv ?? {}, { win32Setx: true });
  const fish = ensureFishSource();
  row("ok", "env", activation.sh);
  if (activation.rcUpdated) row("ok", "shell", `sourced from ${activation.rcUpdated}`);
  if (fish) row("ok", "fish", `sourced from ${fish}`);
  if (activation.setxCount) row("ok", "win32", `${activation.setxCount} var(s) via setx`);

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
