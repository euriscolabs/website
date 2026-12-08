// Dev-only Vite middleware behind the project map. Runs only under
// `astro dev` (configureServer never fires in a production build).
//
//   POST /api/map { action: "add" | "remove", from: "<dep>", to: "<dependent>" }
//   POST /api/map { action: "create", title: "New Project" }
//   POST /api/map { action: "update", slug, fields: { title, description, status, category, tags, featured, order } }
//   POST /api/map { action: "delete", slug }   (cascades: removed from every other depends list)
//
// Edits frontmatter, spawns empty project files, deletes project folders.
// Rejects unknown slugs, self-references, and dependency cycles (which
// would fail the next build).
//
// Projects collected from their own repos (scripts/collect-projects.mjs)
// are generated copies: an edit here would be gone after the next collect.
// They can be linked to, but every change to their own file is rejected
// with a pointer to the repo.
import fs from "node:fs";
import path from "node:path";

const PROJECTS = path.resolve("src/pages/projects");
/** Written into every collected project folder by scripts/collect-projects.mjs. */
const SOURCE_MARKER = ".project-source.json";

/** "owner/repo" a project is collected from, or undefined if it is written here. */
function sourceRepo(slug) {
  try {
    const marker = JSON.parse(fs.readFileSync(path.join(PROJECTS, slug, SOURCE_MARKER), "utf8"));
    return marker.repo ?? "its own repo";
  } catch {
    return undefined;
  }
}

function checkWritable(slug) {
  const repo = sourceRepo(slug);
  if (repo) {
    throw new Error(
      `"${slug}" comes from ${repo} and cannot be changed here. Edit site/index.md in that repo. ` +
        "To take it off the site, remove the topic from that repo.",
    );
  }
}

function entryFile(slug) {
  for (const name of ["index.md", "index.mdx"]) {
    const p = path.join(PROJECTS, slug, name);
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

function checkSlug(slug) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(slug ?? "")) throw new Error(`bad slug "${slug}"`);
  if (!entryFile(slug)) throw new Error(`unknown project "${slug}"`);
}

const FM_RE = /^(---\r?\n)([\s\S]*?)(\r?\n---)/;

function readDepends(slug) {
  const file = entryFile(slug);
  if (!file) return [];
  const fm = fs.readFileSync(file, "utf8").match(FM_RE)?.[0] ?? "";
  const line = fm.match(/^depends:\s*\[(.*)\]\s*$/m);
  if (!line) return [];
  return line[1]
    .split(",")
    .map((s) => s.trim().replace(/^["']|["']$/g, ""))
    .filter(Boolean);
}

function wouldCycle(from, to) {
  // adding "to depends on from" cycles iff `to` is already reachable from `from`
  const seen = new Set();
  const stack = [from];
  while (stack.length) {
    const cur = stack.pop();
    if (cur === to) return true;
    if (seen.has(cur)) continue;
    seen.add(cur);
    stack.push(...readDepends(cur));
  }
  return false;
}

/** Replace, insert, or (rendered === null) drop one frontmatter line. */
function editFrontmatter(file, edit) {
  const text = fs.readFileSync(file, "utf8");
  const m = text.match(FM_RE);
  if (!m) throw new Error(`${path.basename(path.dirname(file))}: no frontmatter`);
  const lines = m[2].split(/\r?\n/);
  const upsert = (key, rendered) => {
    const i = lines.findIndex((l) => l.startsWith(key + ":"));
    if (rendered === null) {
      if (i >= 0) lines.splice(i, 1);
    } else if (i >= 0) {
      lines[i] = rendered;
    } else {
      lines.push(rendered);
    }
  };
  edit(upsert);
  fs.writeFileSync(
    file,
    text.slice(0, m[1].length) + lines.join("\n") + text.slice(m[1].length + m[2].length),
  );
}

const renderDepends = (list) =>
  list.length ? `depends: [${list.map((s) => JSON.stringify(s)).join(", ")}]` : null;

function editDepends(action, from, to) {
  checkSlug(from);
  checkSlug(to);
  checkWritable(to); // the edge is stored in the dependent's frontmatter
  if (from === to) throw new Error("a project cannot depend on itself");
  if (action === "add" && wouldCycle(from, to))
    throw new Error(`"${to} depends on ${from}" would create a dependency cycle`);

  const current = readDepends(to);
  const next =
    action === "add" ? [...new Set([...current, from])] : current.filter((s) => s !== from);
  if (next.join() === current.join()) return { ok: true, unchanged: true, depends: current };
  editFrontmatter(entryFile(to), (upsert) => upsert("depends", renderDepends(next)));
  return { ok: true, depends: next };
}

function createProject(title) {
  title = (title ?? "").trim();
  if (!title) throw new Error("empty title");
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (!slug) throw new Error(`cannot derive a slug from "${title}"`);
  const dir = path.join(PROJECTS, slug);
  if (fs.existsSync(dir)) throw new Error(`project "${slug}" already exists`);
  fs.mkdirSync(dir);
  fs.writeFileSync(
    path.join(dir, "index.md"),
    `---\nlayout: /src/layouts/PageLayout.astro\ntitle: ${JSON.stringify(title)}\ndescription: ""\nstatus: "Idea"\n---\n\n_Nothing written yet._\n`,
  );
  return { ok: true, slug, title };
}

function updateProject(slug, fields) {
  checkSlug(slug);
  checkWritable(slug);
  if (typeof fields !== "object" || fields === null) throw new Error("missing fields");
  const title = String(fields.title ?? "").trim();
  if (!title) throw new Error("empty title");
  const order = fields.order;
  const hasOrder = order !== null && order !== undefined && order !== "";
  if (hasOrder && !Number.isFinite(Number(order)))
    throw new Error(`order must be a number, got "${order}"`);
  const tags = Array.isArray(fields.tags)
    ? fields.tags.map((x) => String(x).trim()).filter(Boolean)
    : [];
  const status = String(fields.status ?? "").trim();
  const category = String(fields.category ?? "").trim();

  editFrontmatter(entryFile(slug), (upsert) => {
    upsert("title", `title: ${JSON.stringify(title)}`);
    upsert("description", `description: ${JSON.stringify(String(fields.description ?? ""))}`);
    upsert("status", status ? `status: ${JSON.stringify(status)}` : null);
    upsert("category", category ? `category: ${JSON.stringify(category)}` : null);
    upsert("tags", tags.length ? `tags: [${tags.map((x) => JSON.stringify(x)).join(", ")}]` : null);
    upsert("featured", fields.featured === true ? "featured: true" : null);
    upsert("order", hasOrder ? `order: ${Number(order)}` : null);
  });
  return { ok: true, slug, title };
}

function deleteProject(slug) {
  checkSlug(slug);
  checkWritable(slug);
  const dependents = fs
    .readdirSync(PROJECTS, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name !== slug && entryFile(d.name))
    .map((d) => d.name)
    .filter((name) => readDepends(name).includes(slug));
  // A collected project that needs this one cannot be edited from here, and
  // its next build would fail on the missing slug: stop before deleting.
  const locked = dependents.find((name) => sourceRepo(name));
  if (locked) {
    throw new Error(
      `"${locked}" depends on "${slug}" and comes from ${sourceRepo(locked)}. Remove the dependency in that repo first.`,
    );
  }
  // cascade first: remove the slug from every project that depends on it
  const removedFrom = [];
  for (const name of dependents) {
    editDepends("remove", slug, name);
    removedFrom.push(name);
  }
  fs.rmSync(path.join(PROJECTS, slug), { recursive: true, force: true });
  return { ok: true, slug, removedFrom };
}

export default function mapEditor() {
  return {
    name: "map-editor",
    configureServer(server) {
      server.middlewares.use("/api/map", (req, res) => {
        res.setHeader("content-type", "application/json");
        if (req.method !== "POST") {
          res.statusCode = 405;
          return res.end(JSON.stringify({ error: "POST only" }));
        }
        let raw = "";
        req.on("data", (chunk) => (raw += chunk));
        req.on("end", () => {
          try {
            const body = JSON.parse(raw);
            let result;
            if (body.action === "add" || body.action === "remove")
              result = editDepends(body.action, body.from, body.to);
            else if (body.action === "create") result = createProject(body.title);
            else if (body.action === "update") result = updateProject(body.slug, body.fields);
            else if (body.action === "delete") result = deleteProject(body.slug);
            else throw new Error(`unknown action "${body.action}"`);
            res.end(JSON.stringify(result));
          } catch (err) {
            res.statusCode = 400;
            res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
          }
        });
      });
    },
  };
}
