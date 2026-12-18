// Runs Astro with the pages of the project repos in place.
//
//   node scripts/run-astro.mjs dev              collect, then the dev server
//   node scripts/run-astro.mjs dev --local ..   the same, checkouts in that
//                                               directory first
//   node scripts/run-astro.mjs build            collect, then build
//
// --local is for scripts/collect-projects.mjs. Every other argument is for
// Astro: `npm run dev -- --port 3000`.
//
// The collected folders are generated copies. They are in src/pages/projects
// only while Astro runs, so that the folders seen there are the projects
// written in this repo. However Astro stops, the copies are put away again,
// unless another dev server or build still uses them.
import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const COLLECTOR = path.join(ROOT, "scripts", "collect-projects.mjs");
/** One empty file per dev server or build that is running, named by its process id. */
const RUNS = path.join(ROOT, "node_modules", ".cache", "site-runs");

function parseArgs(argv) {
  const astro = [];
  const collect = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] !== "--local") {
      astro.push(argv[i]);
      continue;
    }
    collect.push("--local");
    if (argv[i + 1] && !argv[i + 1].startsWith("--")) collect.push(argv[++i]);
  }
  if (!["dev", "build"].includes(astro[0])) {
    throw new Error("usage: node scripts/run-astro.mjs <dev|build> [--local [dir]] [options for astro]");
  }
  // Without a connection the dev server still starts, with the pages collected before.
  if (astro[0] === "dev") collect.push("--soft");
  return { astro, collect };
}

/** Astro's command-line entry, as its package.json names it. */
function astroBin() {
  const dir = path.join(ROOT, "node_modules", "astro");
  let bin;
  try {
    ({ bin } = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8")));
  } catch {
    throw new Error("Astro is not installed. Run `npm install` first.");
  }
  return path.join(dir, typeof bin === "string" ? bin : bin.astro);
}

function isRunning(pid) {
  try {
    process.kill(pid, 0); // signal 0 sends nothing, it only tests
    return true;
  } catch (err) {
    return err.code === "EPERM";
  }
}

/** True while another run uses the collected folders. Forgets runs that were killed. */
function othersRunning() {
  let others = false;
  // No folder: node_modules was replaced while Astro ran.
  for (const name of fs.existsSync(RUNS) ? fs.readdirSync(RUNS) : []) {
    const pid = Number(name);
    if (pid === process.pid) continue;
    if (Number.isInteger(pid) && isRunning(pid)) others = true;
    else fs.rmSync(path.join(RUNS, name), { force: true });
  }
  return others;
}

let args;
let bin;
try {
  args = parseArgs(process.argv.slice(2));
  bin = astroBin();
} catch (err) {
  console.error(`[run-astro] FAILED — ${err.message}`);
  process.exit(1);
}

// Sign in before collecting: a run that ends meanwhile leaves the folders alone.
fs.mkdirSync(RUNS, { recursive: true });
const ticket = path.join(RUNS, String(process.pid));
fs.writeFileSync(ticket, "");

let astro;
// Ctrl+C and a closed terminal reach Astro as well: stay alive until it has
// stopped. Elsewhere than on Windows a signal can also be sent to this
// process alone, so pass it on.
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP", "SIGBREAK"]) {
  process.on(signal, () => {
    if (process.platform !== "win32") astro?.kill(signal);
  });
}

function finish(code) {
  fs.rmSync(ticket, { force: true });
  if (!othersRunning()) {
    const { status } = spawnSync(process.execPath, [COLLECTOR, "--put-away"], { stdio: "inherit" });
    if (status !== 0) {
      console.warn("[run-astro] WARNING — the collected project pages are still in src/pages/projects");
    }
  }
  process.exit(code);
}

const collected = spawnSync(process.execPath, [COLLECTOR, ...args.collect], { stdio: "inherit" });
if (collected.status !== 0) finish(collected.status ?? 1);

astro = spawn(process.execPath, [bin, ...args.astro], { cwd: ROOT, stdio: "inherit" });
astro.on("error", (err) => {
  console.error(`[run-astro] FAILED — cannot start Astro (${err.message})`);
  finish(1);
});
astro.on("exit", (code, signal) => finish(code ?? (signal === "SIGINT" ? 130 : 1)));
