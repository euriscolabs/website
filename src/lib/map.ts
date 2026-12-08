// Force-directed layout for the project map (Obsidian-style): nodes repel
// each other, `depends` edges act as springs, and weak gravity keeps the
// field in one cluster — no separate section for unconnected projects.
//
// Everything here is pure and deterministic (seeded by node id), so the
// server can pre-run the simulation and the client hydrates the exact
// same picture before animating on from it.

export interface MapNode {
  id: string;
  title: string;
  status?: string;
  url: string;
  description?: string;
  category?: string;
  tags?: string[];
  featured?: boolean;
  order?: number;
}

export interface MapEdge {
  /** dependency (must exist first) */
  from: string;
  /** dependent */
  to: string;
}

export interface SimNode {
  node: MapNode;
  x: number;
  y: number;
  vx: number;
  vy: number;
  lines: string[];
}

export const NODE_W = 170;
export const NODE_H = 46;

// physics constants (tuned by eye; the smoke test guards the envelope)
const REPULSION = 30000;
const SPRING = 0.08;
const REST = 230;
const GRAVITY = 0.006;
const DAMPING = 0.6;
/** cards are wide: x-distance is scaled down so nodes spread horizontally */
const X_SQUEEZE = 1.9;

/** Wrap a title into at most two lines of ~20 characters. */
export function wrapTitle(title: string, max = 20, maxLines = 2): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of title.split(" ")) {
    if (line && (line + " " + word).length > max) {
      lines.push(line);
      line = word;
    } else {
      line = line ? line + " " + word : word;
    }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = kept[maxLines - 1].slice(0, max - 1) + "…";
    return kept;
  }
  return lines;
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Deterministic starting positions on a jittered disc. */
export function seedNodes(nodes: MapNode[]): SimNode[] {
  const R = 120 + nodes.length * 16;
  return nodes.map((n) => {
    const h = hash(n.id);
    const angle = ((h % 3600) / 3600) * Math.PI * 2;
    const r = R * (0.3 + (((h >>> 8) % 1000) / 1000) * 0.7);
    return {
      node: n,
      x: Math.cos(angle) * r * 1.5,
      y: Math.sin(angle) * r,
      vx: 0,
      vy: 0,
      lines: wrapTitle(n.title),
    };
  });
}

/** One simulation tick; mutates the nodes. */
export function simStep(sims: SimNode[], edges: MapEdge[], alpha: number): void {
  const byId = new Map(sims.map((s) => [s.node.id, s]));

  for (let i = 0; i < sims.length; i++) {
    for (let j = i + 1; j < sims.length; j++) {
      const a = sims[i];
      const b = sims[j];
      const ex = (a.x - b.x) / X_SQUEEZE;
      const ey = a.y - b.y;
      const d2 = Math.max(ex * ex + ey * ey, 900);
      const d = Math.sqrt(d2);
      const f = (REPULSION * alpha) / d2;
      const fx = (f * ex) / d;
      const fy = (f * ey) / d;
      a.vx += fx;
      a.vy += fy;
      b.vx -= fx;
      b.vy -= fy;
    }
  }

  for (const e of edges) {
    const a = byId.get(e.from);
    const b = byId.get(e.to);
    if (!a || !b) continue;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.max(Math.hypot(dx, dy), 1);
    const f = SPRING * alpha * (d - REST);
    const fx = (f * dx) / d;
    const fy = (f * dy) / d;
    a.vx += fx;
    a.vy += fy;
    b.vx -= fx;
    b.vy -= fy;
  }

  for (const s of sims) {
    s.vx += -s.x * GRAVITY * alpha;
    s.vy += -s.y * GRAVITY * alpha;
    s.vx *= DAMPING;
    s.vy *= DAMPING;
    s.x += s.vx;
    s.y += s.vy;
  }
}

/** Run the simulation to a near-settled state (used for the SSR snapshot). */
export function warmup(sims: SimNode[], edges: MapEdge[], ticks = 300): void {
  for (let i = 0; i < ticks; i++) {
    const alpha = 1 - (i / ticks) * 0.9;
    simStep(sims, edges, alpha);
  }
}

/** Bounding box of all nodes, with padding. */
export function bounds(sims: SimNode[], pad = 60) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const s of sims) {
    minX = Math.min(minX, s.x - NODE_W / 2);
    maxX = Math.max(maxX, s.x + NODE_W / 2);
    minY = Math.min(minY, s.y - NODE_H / 2);
    maxY = Math.max(maxY, s.y + NODE_H / 2);
  }
  if (!isFinite(minX)) return { minX: -100, minY: -100, maxX: 100, maxY: 100 };
  return { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad };
}

/** Edge endpoints trimmed to the node card borders (for arrowheads). */
export function trimEdge(a: SimNode, b: SimNode) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.max(Math.hypot(dx, dy), 1);
  const ux = dx / d;
  const uy = dy / d;
  const exit = (m: number) =>
    Math.min(
      Math.abs(ux) > 1e-6 ? (NODE_W / 2 + m) / Math.abs(ux) : Infinity,
      Math.abs(uy) > 1e-6 ? (NODE_H / 2 + m) / Math.abs(uy) : Infinity,
    );
  const tA = Math.min(exit(4), d / 2);
  const tB = Math.min(exit(10), d / 2);
  return {
    x1: a.x + ux * tA,
    y1: a.y + uy * tA,
    x2: b.x - ux * tB,
    y2: b.y - uy * tB,
  };
}
