// apps/cli/src/commands/wire.ts - lane-B driver wiring: mint ocproxy client tokens,
// write driver env/config, persist env for terminals. `vidagent wire claude|codex`.
import { readCodexBaseUrls } from "../engine/drivers";
import { section, row, msg, footer, fmt, askConfirm, isTTY } from "../ui";
import { VERSION } from "../version";
import { setManagedEnv, activateShellEnv, ensureFishSource, readManaged } from "../engine/config";
import * as ocx from "../engine/ocproxy";
import { claudeDriverPlan, codexDriverPlan, codexConfigPath, applyDriverFiles } from "../engine/drivers";
import { laneById } from "@vidagent/core";



export async function wireCommand(args: string[]): Promise<void> {
  const t0 = performance.now();
  const yes = args.includes("--yes");
  const flagsYes = yes;
  const driver = args.find((a) => !a.startsWith("--")) ?? (isTTY() ? "ask" : null);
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

  // 2. an enabled upstream to route through
  let upstream = args.find((a) => a.startsWith("--upstream"))?.split("=")[1];
  const ups = ocx.enabledUpstreams();
  if (!upstream) {
    if (ups.length === 1) upstream = ups[0];
    else if (ups.length > 1 && isTTY()) {
      // pick from existing
      console.log(`  ${fmt.dim("enabled upstreams:")} ${ups.join(", ")}`);
      process.stdout.write("  route through which upstream? [Enter = first] ");
      const buf = await Bun.stdin.stream()[Symbol.asyncIterator]().next();
      const answer = (buf.value ? new TextDecoder().decode(buf.value) : "").trim();
      upstream = answer || ups[0];
    } else if (ups.length > 1) {
      upstream = ups[0];
    }
  }
  if (!upstream) {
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
    upstream = "freeai";
    row("ok", "upstream", "freeai created");
  }

  // 3. mint client token (ocproxy generates the secret - shown once).
  // Re-wiring: the old token's secret can't be recovered (hash-only), so offer
  // remove + re-mint instead of failing.
  const tokenName = driver === "claude" ? "claude-studio" : "codex-studio";
  let mint = ocx.mintToken(tokenName, upstream);
  if (!mint.ok && mint.exists) {
    const redo = flagsYes || (isTTY() ? await askConfirm(`token '${tokenName}' exists - remove and re-mint?`) : false);
    if (!redo) {
      msg.info(`keeping existing token - nothing changed (re-run to re-mint)`);
      return;
    }
    if (!ocx.tokenRemove(tokenName)) {
      msg.fail(`could not remove '${tokenName}'`);
      return;
    }
    row("ok", "token", `${tokenName} removed`);
    mint = ocx.mintToken(tokenName, upstream);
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
  } else {
    const plan = codexDriverPlan(port, mint.secret!);
    env = plan.env;
    if (plan.files.length) applyDriverFiles(plan);
    for (const n of plan.notes) msg.info(n);
  }
  setManagedEnv(env);
  const activation = activateShellEnv(readManaged().managedEnv ?? {}, { win32Setx: true });
  const fish = ensureFishSource();
  row("ok", "env", activation.sh);
  if (activation.rcUpdated) row("ok", "shell", `sourced from ${activation.rcUpdated}`);
  if (fish) row("ok", "fish", `sourced from ${fish}`);
  if (activation.setxCount) row("ok", "win32", `${activation.setxCount} var(s) via setx`);
  msg.info(`restart terminals (or: source ${activation.sh})`);

  // 5. guidance
  msg.info(`restart terminals (or: source ${activation.sh})`);
  if (driver === "claude") msg.info("test: open agentcut Studio - its chat box should detect 'claude' now");
  else msg.info(`test: codex config at ${codexConfigPath()} points at the hub`);

  footer([`${driver} wired → ${upstream}`], performance.now() - t0);
}

async function promptValue(label: string, def: string): Promise<string> {
  if (!isTTY()) return def;
  process.stdout.write(`  ${label}${def ? fmt.dim(` [${def}]`) : ""}: `);
  const buf = await Bun.stdin.stream()[Symbol.asyncIterator]().next();
  const v = (buf.value ? new TextDecoder().decode(buf.value) : "").trim();
  return v || def;
}
