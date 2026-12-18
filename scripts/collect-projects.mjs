// Collects the pages of projects that live in their own repos.
//
// Every repo of OWNER tagged with the GitHub topic TOPIC is a project. Its
// `site/` folder is copied to src/pages/projects/<repo>/, so `site/index.md`
// is routed at /projects/<repo> like a project written in this repo.
//
//   node scripts/collect-projects.mjs              collect from GitHub
//   node scripts/collect-projects.mjs --local ..   prefer the site/ folders of
//                                                  checkouts in that directory
//                                                  (preview pages before pushing)
//   --soft   on failure, warn and keep what was collected before (dev server)
//   node scripts/collect-projects.mjs --put-away   move the collected folders
//                                                  out of src/pages again
//
// Token, first one found: PROJECT_REPOS_TOKEN, GH_TOKEN, GITHUB_TOKEN, then
// `gh auth token`. Without a token only public repos are visible.
//
// A collected folder is a generated copy. It gets a .gitignore that ignores
// the whole folder, and a MARKER file that names its source. Only folders
// with the marker are ever overwritten or removed. A hand-written folder
// with the name of a tagged repo stops the run: a project lives in one place.
//
// Astro only builds pages that sit in src/pages, so the copies have to be
// there while it runs, and only then. scripts/run-astro.mjs puts them away in
// CACHE when Astro stops, and the next run takes them out again first. That
// way files that did not change still skip the download, and the dev server
// still starts without a connection.
//
// No npm dependencies: the deploy workflow runs this before `npm install`.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const OWNER = "euriscolabs";
const TOPIC = "euriscolabs-site";
const SITE_DIR = "site";
/** Marks a folder as collected. scripts/map-editor.mjs checks for it too. */
const MARKER = ".project-source.json";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const DEST = path.join(ROOT, "src", "pages", "projects");
/** Where the collected folders wait between two runs of Astro. */
const CACHE = path.join(ROOT, "node_modules", ".cache", "project-pages");
const API = "https://api.github.com";
/** File types Astro routes: a repo named like one of these pages would collide. */
const PAGE_EXTENSIONS = [".astro", ".md", ".mdx", ".html", ".js", ".ts"];

const log = (message) => console.log(`[collect] ${message}`);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

function parseArgs(argv) {
  const options = { soft: false, local: undefined, putAway: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--soft") {
      options.soft = true;
    } else if (argv[i] === "--put-away") {
      options.putAway = true;
    } else if (argv[i] === "--local") {
      const dir = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : "..";
      options.local = path.resolve(ROOT, dir);
    } else {
      throw new Error(`unknown argument "${argv[i]}"`);
    }
  }
  return options;
}

function findToken() {
  for (const name of ["PROJECT_REPOS_TOKEN", "GH_TOKEN", "GITHUB_TOKEN"]) {
    if (process.env[name]) return process.env[name];
  }
  try {
    const out = execFileSync("gh", ["auth", "token"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    return out.trim() || undefined;
  } catch {
    return undefined; // GitHub CLI missing or not logged in
  }
}

/**
 * GET against the GitHub API: JSON by default, the raw bytes of a blob with
 * `bytes`. A stalled request is cut off, and network errors and 5xx are
 * retried twice, so a bad connection cannot hang the dev server's start.
 */
function githubClient(token) {
  const headers = {
    "User-Agent": "site-collector",
    "X-GitHub-Api-Version": "2022-11-28",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  const rateLimited = (res) =>
    [403, 429].includes(res.status) && res.headers.get("x-ratelimit-remaining") === "0";

  async function explain(res, pathname) {
    if (res.status === 401) return "GitHub rejected the token: it is expired, revoked or mistyped.";
    if (rateLimited(res)) {
      const reset = new Date(Number(res.headers.get("x-ratelimit-reset")) * 1000);
      const hint = token ? "" : " No token is set, so the limit is low.";
      return `GitHub rate limit reached, it resets at ${reset.toLocaleTimeString()}.${hint}`;
    }
    let detail = "";
    try {
      detail = (await res.json()).message ?? "";
    } catch {
      // no JSON body
    }
    return `GitHub answered ${res.status} for ${pathname}${detail ? `: ${detail}` : ""}`;
  }

  return async function get(pathname, { bytes = false } = {}) {
    const accept = bytes ? "application/vnd.github.raw+json" : "application/vnd.github+json";
    for (let attempt = 1; ; attempt++) {
      let res;
      try {
        res = await fetch(API + pathname, {
          headers: { ...headers, Accept: accept },
          signal: AbortSignal.timeout(bytes ? 120_000 : 20_000),
        });
        if (res.ok) return bytes ? Buffer.from(await res.arrayBuffer()) : await res.json();
      } catch (err) {
        if (attempt < 3) {
          await sleep(attempt * 1000);
          continue;
        }
        throw new Error(`cannot reach GitHub (${err.cause?.code ?? err.message})`);
      }
      if (res.status >= 500 && attempt < 3) {
        await sleep(attempt * 1000);
        continue;
      }
      throw Object.assign(new Error(await explain(res, pathname)), {
        status: res.status,
        rateLimited: rateLimited(res),
      });
    }
  };
}

/** Every item of a paged list endpoint. */
async function listAll(get, pathname) {
  const items = [];
  for (let page = 1; ; page++) {
    const batch = await get(`${pathname}?per_page=100&page=${page}`);
    items.push(...batch);
    if (batch.length < 100) return items;
  }
}

/**
 * Repos of OWNER that carry TOPIC, by name.
 *
 * A personal token lists every repo it can read, private ones included.
 * The token of a workflow run is not a user and gets 403 there: like a call
 * without a token, it sees the public repos only.
 */
async function findRepos(get, token) {
  let repos;
  if (token) {
    try {
      repos = await listAll(get, "/user/repos");
    } catch (err) {
      if (err.status !== 403 || err.rateLimited) throw err;
    }
  }
  repos ??= await listAll(get, `/users/${OWNER}/repos`);
  return repos
    .filter((repo) => repo.owner.login.toLowerCase() === OWNER.toLowerCase())
    .filter((repo) => (repo.topics ?? []).includes(TOPIC))
    .map((repo) => ({ name: repo.name, branch: repo.default_branch }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Git's object id of a file: lets unchanged files skip the download. */
function blobSha(data) {
  return createHash("sha1").update(`blob ${data.length}\0`).update(data).digest("hex");
}

/** Relative paths ("a/b.md") of every file under dir. */
function walk(dir, base = dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(abs, base, out);
    else if (entry.isFile()) out.push(path.relative(base, abs).split(path.sep).join("/"));
  }
  return out;
}

function removeEmptyDirs(dir, isRoot = true) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) removeEmptyDirs(path.join(dir, entry.name), false);
  }
  if (!isRoot && fs.readdirSync(dir).length === 0) fs.rmdirSync(dir);
}

function writeIfChanged(file, text) {
  if (fs.existsSync(file) && fs.readFileSync(file, "utf8") === text) return;
  fs.writeFileSync(file, text);
}

async function mapLimit(items, limit, fn) {
  let next = 0;
  const worker = async () => {
    while (next < items.length) await fn(items[next++]);
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
}

/** <repo>/site at the head of the default branch, read through the API. */
async function githubSource(get, repo) {
  const base = `/repos/${OWNER}/${repo.name}`;
  const branch = await get(`${base}/branches/${encodeURIComponent(repo.branch)}`);
  const commit = branch.commit.sha;
  const tree = await get(`${base}/git/trees/${commit}?recursive=1`);
  if (tree.truncated) throw new Error(`${repo.name} has too many files to list in one request`);
  const files = tree.tree
    // blobs only; mode 120000 is a symlink
    .filter((e) => e.type === "blob" && e.mode !== "120000" && e.path.startsWith(`${SITE_DIR}/`))
    .map((e) => ({
      path: e.path.slice(SITE_DIR.length + 1),
      sha: e.sha,
      read: () => get(`${base}/git/blobs/${e.sha}`, { bytes: true }),
    }));
  return { label: `@${commit.slice(0, 7)}`, origin: { source: "github", commit }, files };
}

/** site/ of a checkout on this machine, uncommitted edits included. */
function localSource(dir) {
  const files = walk(dir).map((rel) => ({
    path: rel,
    sha: undefined,
    read: () => fs.promises.readFile(path.join(dir, ...rel.split("/"))),
  }));
  const shown = path.relative(ROOT, dir).split(path.sep).join("/");
  return { label: `from ${shown}`, origin: { source: "local", path: shown }, files };
}

/** Make src/pages/projects/<repo>/ an exact copy of the source's files. */
async function collect(repo, source) {
  const name = repo.name;
  if (!/^[a-z0-9][a-z0-9-]*$/.test(name)) {
    throw new Error(
      `${OWNER}/${name} cannot be a URL segment. Use lowercase letters, digits and hyphens in the repo name.`,
    );
  }
  for (const ext of PAGE_EXTENSIONS) {
    if (fs.existsSync(path.join(DEST, name + ext))) {
      throw new Error(`/projects/${name} is already a page of this site (${name}${ext}). Rename the repo.`);
    }
  }

  // Dotfiles are not pages, and .gitignore and the marker are ours.
  const files = source.files.filter((f) => !f.path.split("/").some((s) => s.startsWith(".")));
  for (const f of files) {
    if (f.path.includes("\\") || f.path.split("/").some((s) => s === "" || s === "..")) {
      throw new Error(`${name}: refusing the path "${f.path}"`);
    }
  }
  if (!files.some((f) => /^index\.mdx?$/.test(f.path))) {
    throw new Error(
      `${OWNER}/${name} has the topic ${TOPIC} but no ${SITE_DIR}/index.md. Add the page or remove the topic.`,
    );
  }

  const dest = path.join(DEST, name);
  // Exact names on disk: a case-only rename must count as a new file.
  const existing = new Set(walk(dest));
  if (existing.size > 0 && !existing.has(MARKER)) {
    throw new Error(
      `src/pages/projects/${name} is written in this repo, and ${OWNER}/${name} has the topic ${TOPIC}. ` +
        "A project lives in one place: delete the folder here or remove the topic there.",
    );
  }

  // Read everything that changed before touching the folder.
  const writes = [];
  await mapLimit(files, 8, async (f) => {
    const target = path.join(dest, ...f.path.split("/"));
    const current = existing.has(f.path) ? fs.readFileSync(target) : undefined;
    if (current && f.sha && blobSha(current) === f.sha) return;
    const data = await f.read();
    if (f.sha && blobSha(data) !== f.sha) throw new Error(`${name}: ${f.path} arrived damaged`);
    if (current && current.equals(data)) return;
    writes.push({ target, data });
  });

  fs.mkdirSync(dest, { recursive: true });
  writeIfChanged(
    path.join(dest, ".gitignore"),
    `# Generated by scripts/collect-projects.mjs. Edit these pages in ${OWNER}/${name}, folder ${SITE_DIR}/.\n*\n`,
  );
  writeIfChanged(
    path.join(dest, MARKER),
    JSON.stringify({ repo: `${OWNER}/${name}`, ...source.origin }, null, 2) + "\n",
  );

  const keep = new Set([".gitignore", MARKER, ...files.map((f) => f.path)]);
  let removed = 0;
  for (const rel of existing) {
    if (keep.has(rel)) continue;
    fs.rmSync(path.join(dest, ...rel.split("/")));
    removed++;
  }
  removeEmptyDirs(dest);
  for (const { target, data } of writes) {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, data);
  }

  const changes = [writes.length && `${writes.length} written`, removed && `${removed} removed`]
    .filter(Boolean)
    .join(", ");
  return `${name} ${source.label}: ${plural(files.length, "file")}, ${changes || "unchanged"}`;
}

/** Names of the collected folders in dir: the ones with the marker. */
function collectedIn(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && fs.existsSync(path.join(dir, entry.name, MARKER)))
    .map((entry) => entry.name);
}

/** Drop collected folders whose repo is gone or no longer tagged. */
function prune(wanted) {
  for (const name of collectedIn(DEST)) {
    if (wanted.has(name)) continue;
    fs.rmSync(path.join(DEST, name), { recursive: true });
    log(`${name}: removed, ${OWNER}/${name} no longer has the topic ${TOPIC}`);
  }
}

function removeDir(dir) {
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}

/**
 * Rename a folder. Windows refuses for a moment while a virus scanner or
 * the search index reads a file in it, so try a few times.
 */
function moveDir(from, to) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  for (let attempt = 1; ; attempt++) {
    try {
      fs.renameSync(from, to);
      return;
    } catch (err) {
      if (attempt === 5 || !["EPERM", "EBUSY", "EACCES"].includes(err.code)) throw err;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, attempt * 100);
    }
  }
}

/** Move the collected folders out of src/pages/projects, to CACHE. */
function putAway() {
  const names = collectedIn(DEST);
  for (const name of names) {
    const dir = path.join(DEST, name);
    const cached = path.join(CACHE, name);
    try {
      removeDir(cached);
      moveDir(dir, cached);
    } catch {
      removeDir(dir); // cannot keep the copy: the next run downloads it again
    }
  }
  if (names.length > 0) log(`put ${plural(names.length, "collected project")} away`);
}

/** Move the folders in CACHE back to src/pages/projects. */
function takeOut() {
  for (const name of collectedIn(CACHE)) {
    const cached = path.join(CACHE, name);
    const dir = path.join(DEST, name);
    try {
      // A folder that is there already is the newer copy, or is written in
      // this repo: collect() tells them apart.
      if (fs.existsSync(dir)) removeDir(cached);
      else moveDir(cached, dir);
    } catch {
      // Without the cached copy the folder is downloaded again.
    }
  }
}

async function main(options) {
  if (options.putAway) {
    putAway();
    return;
  }
  if (process.env.PROJECT_PAGES_COLLECTED === "1") {
    log("project pages were collected earlier in this run");
    return;
  }
  takeOut();

  const token = findToken();
  const get = githubClient(token);
  const repos = await findRepos(get, token);
  if (repos.length === 0) {
    throw new Error(
      `no repo of ${OWNER} with the topic ${TOPIC} is visible. ` +
        (token
          ? "The token cannot read the project repos."
          : "Private repos need a token: log in with `gh auth login`, or set PROJECT_REPOS_TOKEN."),
    );
  }

  // Repos side by side: each one only touches its own folder.
  const results = new Map();
  await mapLimit(repos, 6, async (repo) => {
    const checkout = options.local && path.join(options.local, repo.name, SITE_DIR);
    const source =
      checkout && fs.existsSync(checkout) ? localSource(checkout) : await githubSource(get, repo);
    results.set(repo.name, await collect(repo, source));
  });
  for (const repo of repos) log(results.get(repo.name));
  prune(new Set(repos.map((repo) => repo.name)));
  log(`${plural(repos.length, "project")} from ${OWNER} repos with the topic ${TOPIC}`);
}

let options = { soft: false };
try {
  options = parseArgs(process.argv.slice(2));
  await main(options);
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  if (options.soft) {
    console.warn(`[collect] WARNING — ${message}`);
    console.warn("[collect] keeping the project pages collected before");
  } else {
    console.error(`[collect] FAILED — ${message}`);
    process.exit(1);
  }
}
