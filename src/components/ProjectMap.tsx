// The project map, Obsidian-style: a force-directed field of all projects
// (repulsion + `depends` springs + weak gravity), pannable and zoomable
// like a diagram canvas. The simulation is deterministic and pre-warmed,
// so the server-rendered snapshot matches the first client frame.
//
// Production: read-only — hover highlights neighbours, drag shoves the
// field, click opens the project page.
// Dev (`editable`, via scripts/map-editor.mjs): the toolbar adds projects;
// clicking a node opens a sidebar with its frontmatter as a form (and
// delete); dragging the dot on a card's edge links it to another project;
// clicking an edge unlinks.
import { useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import {
  seedNodes,
  simStep,
  warmup,
  bounds,
  trimEdge,
  NODE_W,
  NODE_H,
  wrapTitle,
  type MapNode,
  type MapEdge,
  type SimNode,
} from "../lib/map";
import { statusFill } from "../lib/status";

interface Props {
  nodes: MapNode[];
  edges: MapEdge[];
  editable: boolean;
}

type Pointer =
  | { mode: "pan"; startX: number; startY: number; tx: number; ty: number; moved: boolean }
  | { mode: "move"; id: string; moved: boolean }
  | { mode: "link"; from: string; x: number; y: number; moved: boolean };

const SSR_VIEW = { w: 1000, h: 600 };
const STATUSES = ["In Progress", "Design", "Planning", "Idea"];
const CATEGORIES = [
  "Manufacturing",
  "Engineering",
  "Electronics",
  "Energy",
  "Robotics",
  "Software",
  "Health",
  "Food",
  "Fitness",
  "Household",
  "Construction",
  "Education",
  "Art",
  "Workshop",
];

async function api<T>(body: object): Promise<T> {
  const res = await fetch("/api/map", { method: "POST", body: JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? res.statusText);
  return data;
}

interface SidebarForm {
  title: string;
  description: string;
  status: string;
  category: string;
  tags: string;
  featured: boolean;
  order: string;
}

const inputCls =
  "w-full rounded-md border border-border px-2 py-1.5 text-xs focus:outline-none focus:border-blue";
const labelCls = "block text-[11px] font-medium text-muted mb-1";

function Sidebar({
  sim,
  depends,
  onSave,
  onDelete,
  onUnlink,
  onClose,
}: {
  sim: SimNode;
  depends: { id: string; title: string }[];
  onSave: (form: SidebarForm) => Promise<void>;
  onDelete: () => void;
  onUnlink: (dep: string) => void;
  onClose: () => void;
}) {
  const n = sim.node;
  const [form, setForm] = useState<SidebarForm>({
    title: n.title,
    description: n.description ?? "",
    status: n.status ?? "Idea",
    category: n.category ?? "",
    tags: (n.tags ?? []).join(", "),
    featured: n.featured ?? false,
    order: n.order !== undefined ? String(n.order) : "",
  });
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<SidebarForm>) => setForm({ ...form, ...patch });

  const save = async () => {
    setSaving(true);
    try {
      await onSave(form);
    } finally {
      setSaving(false);
    }
  };

  return (
    <aside className="w-72 shrink-0 border-l border-border bg-white flex flex-col min-h-0">
      <div className="shrink-0 flex items-center justify-between gap-2 border-b border-border px-3 py-2">
        <span className="text-xs font-semibold text-navy truncate">{n.title}</span>
        <span className="ml-auto text-[10px] text-muted truncate">{n.id}</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="text-muted hover:text-navy px-1"
        >
          ✕
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-3 py-3 flex flex-col gap-3 text-xs">
        <div>
          <label className={labelCls} htmlFor="pm-title">Title</label>
          <input
            id="pm-title"
            className={inputCls}
            value={form.title}
            onChange={(e) => set({ title: e.target.value })}
            onKeyDown={(e) => e.key === "Enter" && save()}
          />
        </div>
        <div>
          <label className={labelCls} htmlFor="pm-desc">Description</label>
          <textarea
            id="pm-desc"
            className={`${inputCls} resize-y min-h-16`}
            value={form.description}
            onChange={(e) => set({ description: e.target.value })}
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className={labelCls} htmlFor="pm-status">Status</label>
            <select
              id="pm-status"
              className={inputCls}
              value={form.status}
              onChange={(e) => set({ status: e.target.value })}
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
              {!STATUSES.includes(form.status) && <option value={form.status}>{form.status}</option>}
            </select>
          </div>
          <div>
            <label className={labelCls} htmlFor="pm-category">Category</label>
            <select
              id="pm-category"
              className={inputCls}
              value={form.category}
              onChange={(e) => set({ category: e.target.value })}
            >
              <option value="">—</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
              {form.category && !CATEGORIES.includes(form.category) && (
                <option value={form.category}>{form.category}</option>
              )}
            </select>
          </div>
        </div>
        <div>
          <label className={labelCls} htmlFor="pm-tags">
            Tags <span className="font-normal">(comma-separated)</span>
          </label>
          <input
            id="pm-tags"
            className={inputCls}
            value={form.tags}
            onChange={(e) => set({ tags: e.target.value })}
          />
        </div>
        <div className="grid grid-cols-2 gap-2 items-end">
          <div>
            <label className={labelCls} htmlFor="pm-order">Order</label>
            <input
              id="pm-order"
              className={inputCls}
              type="number"
              value={form.order}
              onChange={(e) => set({ order: e.target.value })}
              placeholder="—"
            />
          </div>
          <label className="flex items-center gap-2 py-1.5 text-xs text-navy">
            <input
              type="checkbox"
              checked={form.featured}
              onChange={(e) => set({ featured: e.target.checked })}
            />
            Featured
          </label>
        </div>

        <div>
          <span className={labelCls}>Depends on</span>
          {depends.length === 0 ? (
            <p className="text-muted">Nothing — drag the dot on another card onto this one.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {depends.map((d) => (
                <span
                  key={d.id}
                  className="inline-flex items-center gap-1 border border-border rounded px-1.5 py-0.5 text-[11px] text-navy"
                >
                  {d.title}
                  <button
                    type="button"
                    aria-label={`Remove dependency ${d.title}`}
                    onClick={() => onUnlink(d.id)}
                    className="text-muted hover:text-red-700"
                  >
                    ✕
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        <a href={n.url} className="text-blue hover:underline">Open page →</a>
      </div>

      <div className="shrink-0 flex items-center gap-2 border-t border-border px-3 py-2">
        <button
          type="button"
          onClick={save}
          disabled={saving || !form.title.trim()}
          className="rounded-md bg-blue px-3 py-1.5 text-xs font-medium text-white transition hover:bg-navy disabled:opacity-40"
        >
          {saving ? "Saving…" : "Save"}
        </button>
        <button
          type="button"
          onClick={onDelete}
          className="ml-auto rounded-md border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 transition hover:bg-red-50"
        >
          Delete
        </button>
      </div>
    </aside>
  );
}

export default function ProjectMap({ nodes: initialNodes, edges: initialEdges, editable }: Props) {
  const [edges, setEdges] = useState(initialEdges);
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [, setFrame] = useState(0);

  const svgRef = useRef<SVGSVGElement>(null);
  const simsRef = useRef<SimNode[]>(null as unknown as SimNode[]);
  if (simsRef.current === null) {
    const sims = seedNodes(initialNodes);
    warmup(sims, initialEdges);
    simsRef.current = sims;
  }
  const sims = simsRef.current;

  // pan/zoom transform (world -> screen: screen = world * k + t)
  const viewRef = useRef({ tx: 0, ty: 0, k: 1, fitted: false });
  const alphaRef = useRef(0.04); // gentle settle after hydration
  const edgesRef = useRef(edges);
  edgesRef.current = edges;
  const pointerRef = useRef<Pointer | null>(null);
  const redraw = () => setFrame((f) => f + 1);
  const reheat = (a: number) => {
    alphaRef.current = Math.max(alphaRef.current, a);
  };

  // initial SSR-ish view: centre the warmed-up field in an assumed viewport
  if (!viewRef.current.fitted) {
    const b = bounds(sims);
    viewRef.current = {
      k: 1,
      tx: SSR_VIEW.w / 2 - (b.minX + b.maxX) / 2,
      ty: SSR_VIEW.h / 2 - (b.minY + b.maxY) / 2,
      fitted: false,
    };
  }

  const fit = () => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const b = bounds(sims);
    const k = Math.min(rect.width / (b.maxX - b.minX), rect.height / (b.maxY - b.minY), 1.4);
    viewRef.current = {
      k,
      tx: rect.width / 2 - ((b.minX + b.maxX) / 2) * k,
      ty: rect.height / 2 - ((b.minY + b.maxY) / 2) * k,
      fitted: true,
    };
    redraw();
  };

  // simulation loop + initial fit + non-passive wheel zoom + refit on resize
  useEffect(() => {
    fit();
    const onResize = () => fit();
    window.addEventListener("resize", onResize);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelected(null);
    };
    window.addEventListener("keydown", onKey);
    let raf = 0;
    const loop = () => {
      if (alphaRef.current > 0.012) {
        simStep(sims, edgesRef.current, alphaRef.current);
        simStep(sims, edgesRef.current, alphaRef.current);
        alphaRef.current *= 0.985;
        redraw();
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    const svg = svgRef.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = svg.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const view = viewRef.current;
      const factor = Math.exp(-e.deltaY * 0.0015);
      const k = Math.min(Math.max(view.k * factor, 0.15), 3);
      // keep the point under the cursor fixed
      view.tx = px - ((px - view.tx) / view.k) * k;
      view.ty = py - ((py - view.ty) / view.k) * k;
      view.k = k;
      redraw();
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      cancelAnimationFrame(raf);
      svg.removeEventListener("wheel", onWheel);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("keydown", onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toWorld = (e: { clientX: number; clientY: number }) => {
    const rect = svgRef.current!.getBoundingClientRect();
    const { tx, ty, k } = viewRef.current;
    return { x: (e.clientX - rect.left - tx) / k, y: (e.clientY - rect.top - ty) / k };
  };

  const simOf = (id: string) => sims.find((s) => s.node.id === id);
  const titleOf = (id: string) => simOf(id)?.node.title ?? id;

  const linked = useMemo(() => {
    if (!hovered) return null;
    const set = new Set([hovered]);
    for (const e of edges) {
      if (e.from === hovered) set.add(e.to);
      if (e.to === hovered) set.add(e.from);
    }
    return set;
  }, [hovered, edges]);

  const fail = (err: unknown) => alert(err instanceof Error ? err.message : String(err));

  const addProject = async () => {
    const title = newTitle.trim();
    if (!title) return;
    try {
      const { slug } = await api<{ slug: string }>({ action: "create", title });
      const node: MapNode = { id: slug, title, status: "Idea", url: `/projects/${slug}` };
      sims.push({ node, x: 0, y: -40, vx: 0, vy: 0, lines: wrapTitle(title) });
      setNewTitle("");
      setSelected(slug);
      reheat(0.6);
      redraw();
    } catch (err) {
      fail(err);
    }
  };

  const saveNode = async (form: SidebarForm) => {
    if (!selected) return;
    const sim = simOf(selected);
    if (!sim) return;
    const tags = form.tags.split(",").map((t) => t.trim()).filter(Boolean);
    const order = form.order.trim() === "" ? null : Number(form.order);
    try {
      await api({
        action: "update",
        slug: selected,
        fields: {
          title: form.title.trim(),
          description: form.description,
          status: form.status,
          category: form.category,
          tags,
          featured: form.featured,
          order,
        },
      });
      sim.node = {
        ...sim.node,
        title: form.title.trim(),
        description: form.description,
        status: form.status,
        category: form.category || undefined,
        tags,
        featured: form.featured,
        order: order ?? undefined,
      };
      sim.lines = wrapTitle(sim.node.title);
      redraw();
    } catch (err) {
      fail(err);
    }
  };

  const deleteNode = async () => {
    if (!selected) return;
    const sim = simOf(selected);
    if (!sim) return;
    if (
      !confirm(
        `Delete "${sim.node.title}"?\nThis removes the project folder and every file in it (git can restore committed files).`,
      )
    )
      return;
    try {
      await api({ action: "delete", slug: selected });
      simsRef.current = sims.filter((s) => s.node.id !== selected);
      setEdges(edges.filter((e) => e.from !== selected && e.to !== selected));
      setSelected(null);
      reheat(0.4);
      redraw();
    } catch (err) {
      fail(err);
    }
  };

  const addEdge = async (from: string, to: string) => {
    if (edges.some((e) => e.from === from && e.to === to)) return;
    try {
      await api({ action: "add", from, to });
      setEdges([...edges, { from, to }]);
      reheat(0.5);
    } catch (err) {
      fail(err);
    }
  };

  const removeEdge = async (from: string, to: string, confirmed = false) => {
    if (!confirmed && !confirm(`Remove: "${titleOf(to)}" no longer needs "${titleOf(from)}"?`))
      return;
    try {
      await api({ action: "remove", from, to });
      setEdges(edges.filter((e) => !(e.from === from && e.to === to)));
      reheat(0.4);
    } catch (err) {
      fail(err);
    }
  };

  const onPointerDown = (e: ReactPointerEvent) => {
    const target = e.target as Element;
    const handle = editable ? target.closest("[data-handle]") : null;
    const nodeEl = target.closest("[data-node]");
    svgRef.current!.setPointerCapture(e.pointerId);
    if (handle) {
      e.preventDefault();
      const p = toWorld(e);
      pointerRef.current = {
        mode: "link",
        from: handle.getAttribute("data-handle")!,
        x: p.x,
        y: p.y,
        moved: false,
      };
    } else if (nodeEl) {
      e.preventDefault();
      pointerRef.current = { mode: "move", id: nodeEl.getAttribute("data-node")!, moved: false };
    } else {
      const view = viewRef.current;
      pointerRef.current = {
        mode: "pan",
        startX: e.clientX,
        startY: e.clientY,
        tx: view.tx,
        ty: view.ty,
        moved: false,
      };
    }
  };

  const onPointerMove = (e: ReactPointerEvent) => {
    const p = pointerRef.current;
    if (!p) return;
    p.moved = true;
    if (p.mode === "pan") {
      viewRef.current.tx = p.tx + (e.clientX - p.startX);
      viewRef.current.ty = p.ty + (e.clientY - p.startY);
      redraw();
    } else if (p.mode === "move") {
      const sim = simOf(p.id);
      if (sim) {
        const w = toWorld(e);
        sim.x = w.x;
        sim.y = w.y;
        sim.vx = 0;
        sim.vy = 0;
        reheat(0.25);
        redraw();
      }
    } else {
      const w = toWorld(e);
      p.x = w.x;
      p.y = w.y;
      redraw();
    }
  };

  const onPointerUp = (e: ReactPointerEvent) => {
    const p = pointerRef.current;
    pointerRef.current = null;
    if (!p) return;
    if (p.mode === "move" && !p.moved) {
      // clean click on a node
      if (editable) setSelected(p.id);
      else {
        const sim = simOf(p.id);
        if (sim) window.location.assign(sim.node.url);
      }
      return;
    }
    if (p.mode === "pan" && !p.moved && editable) {
      setSelected(null);
      return;
    }
    if (p.mode === "link") {
      if (p.moved) {
        const target = document
          .elementFromPoint(e.clientX, e.clientY)
          ?.closest("[data-node]")
          ?.getAttribute("data-node");
        if (target && target !== p.from) addEdge(p.from, target);
      }
      redraw();
    }
  };

  const { tx, ty, k } = viewRef.current;
  const linkPointer = pointerRef.current?.mode === "link" ? pointerRef.current : null;
  const linkSource = linkPointer?.moved ? simOf(linkPointer.from) : null;
  const selectedSim = selected ? simOf(selected) : null;
  const selectedDepends = selected
    ? edges.filter((e) => e.to === selected).map((e) => ({ id: e.from, title: titleOf(e.from) }))
    : [];

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-border bg-white px-4 py-1.5 text-xs text-muted">
        {editable && (
          <>
            <span className="inline-flex items-center gap-1.5">
              <input
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addProject()}
                placeholder="New project title…"
                className="rounded-md border border-border px-2 py-1 text-xs focus:outline-none focus:border-blue"
              />
              <button
                type="button"
                onClick={addProject}
                className="rounded-md bg-blue px-2.5 py-1 font-medium text-white transition hover:bg-navy disabled:opacity-40"
                disabled={!newTitle.trim()}
              >
                Add
              </button>
            </span>
            <span>click a node to edit · drag the dot to link · click an edge to unlink</span>
          </>
        )}
        <span className="ml-auto inline-flex items-center gap-3">
          <span>scroll to zoom · drag the canvas to pan</span>
          <button type="button" onClick={fit} className="font-medium text-blue hover:underline">
            Fit
          </button>
        </span>
      </div>

      <div className="flex-1 min-h-0 flex">
        <div className="min-w-0 flex-1 bg-white">
          <svg
            ref={svgRef}
            className="block h-full w-full touch-none select-none"
            style={{ cursor: pointerRef.current?.mode === "pan" ? "grabbing" : "grab" }}
            role="img"
            aria-label="Project dependency map"
            fontFamily="var(--brand-font-sans)"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
          >
            <defs>
              <marker
                id="map-arrow"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6.5"
                markerHeight="6.5"
                orient="auto-start-reverse"
              >
                <path d="M0,0 L10,5 L0,10 z" className="fill-sky-blue" />
              </marker>
            </defs>

            <g transform={`translate(${tx},${ty}) scale(${k})`}>
              {edges.map((e) => {
                const a = simOf(e.from);
                const b = simOf(e.to);
                if (!a || !b) return null;
                const t = trimEdge(a, b);
                const active = hovered === e.from || hovered === e.to;
                const dimmed = linked !== null && !active;
                return (
                  <line
                    key={`${e.from}->${e.to}`}
                    x1={t.x1}
                    y1={t.y1}
                    x2={t.x2}
                    y2={t.y2}
                    markerEnd="url(#map-arrow)"
                    strokeWidth={active ? 2.5 : 1.5}
                    className={`${active ? "stroke-blue" : "stroke-sky-blue"} ${dimmed ? "opacity-20" : ""}`}
                  />
                );
              })}
              {editable &&
                edges.map((e) => {
                  const a = simOf(e.from);
                  const b = simOf(e.to);
                  if (!a || !b) return null;
                  const t = trimEdge(a, b);
                  return (
                    <line
                      key={`hit:${e.from}->${e.to}`}
                      x1={t.x1}
                      y1={t.y1}
                      x2={t.x2}
                      y2={t.y2}
                      stroke="transparent"
                      strokeWidth={14 / k}
                      className="cursor-pointer"
                      onClick={() => removeEdge(e.from, e.to)}
                    >
                      <title>Unlink</title>
                    </line>
                  );
                })}

              {linkSource && linkPointer && (
                <line
                  x1={linkSource.x}
                  y1={linkSource.y}
                  x2={linkPointer.x}
                  y2={linkPointer.y}
                  strokeWidth={2}
                  strokeDasharray="6 4"
                  className="stroke-orange pointer-events-none"
                />
              )}

              {sims.map((s) => {
                const dimmed = linked !== null && !linked.has(s.node.id);
                const highlighted =
                  hovered === s.node.id || selected === s.node.id || (linked?.has(s.node.id) ?? false);
                const card = (
                  <g
                    data-node={s.node.id}
                    transform={`translate(${s.x - NODE_W / 2},${s.y - NODE_H / 2})`}
                    className={`cursor-pointer ${dimmed ? "opacity-25" : ""}`}
                    onMouseEnter={() => setHovered(s.node.id)}
                    onMouseLeave={() => setHovered(null)}
                  >
                    <rect
                      width={NODE_W}
                      height={NODE_H}
                      rx="8"
                      strokeWidth={selected === s.node.id ? 2 : 1.5}
                      className={`fill-white transition-[stroke] ${highlighted ? "stroke-blue" : "stroke-border"}`}
                    />
                    <circle cx="15" cy={NODE_H / 2} r="4.5" style={{ fill: statusFill(s.node.status) }} />
                    <text
                      x="28"
                      y={s.lines.length === 1 ? NODE_H / 2 + 4 : NODE_H / 2 - 3}
                      fontSize="11.5"
                      fontWeight="600"
                      className="fill-navy"
                    >
                      {s.lines.map((line, i) => (
                        <tspan key={i} x="28" dy={i === 0 ? 0 : 14}>
                          {line}
                        </tspan>
                      ))}
                    </text>
                    {editable && (
                      <circle
                        data-handle={s.node.id}
                        cx={NODE_W}
                        cy={NODE_H / 2}
                        r="6"
                        strokeWidth="1.5"
                        className="fill-sky-blue stroke-white hover:fill-blue cursor-crosshair"
                      >
                        <title>Drag to link</title>
                      </circle>
                    )}
                  </g>
                );
                return editable ? (
                  <g key={s.node.id}>{card}</g>
                ) : (
                  <a
                    key={s.node.id}
                    href={s.node.url}
                    onClick={(e) => {
                      // mouse navigation is handled on pointerup; keep keyboard (detail 0) native
                      if (e.detail !== 0) e.preventDefault();
                    }}
                    onDragStart={(e) => e.preventDefault()}
                  >
                    {card}
                  </a>
                );
              })}
            </g>
          </svg>
        </div>

        {editable && selectedSim && (
          <Sidebar
            key={selectedSim.node.id}
            sim={selectedSim}
            depends={selectedDepends}
            onSave={saveNode}
            onDelete={deleteNode}
            onUnlink={(dep) => removeEdge(dep, selectedSim.node.id, true)}
            onClose={() => setSelected(null)}
          />
        )}
      </div>
    </div>
  );
}
