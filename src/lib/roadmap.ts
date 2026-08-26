// Layered layout for the project dependency roadmap.
//
// Connected projects are placed in layers by longest path from their roots
// (dependencies above dependents, roadmap.sh style) and ordered within a
// layer by the mean position of their dependencies to limit crossings.
// Projects with no edges form a grid below, so every project is a node.
import { projectGraph, type GraphEdge, type PageMeta } from "./content";

export const NODE_W = 190;
export const NODE_H = 52;
const H_GAP = 28;
const V_GAP = 72;
const GRID_GAP = 16;
const MIN_W = 960;
const PAD = 24;

export interface LaidOutNode {
  id: string;
  page: PageMeta;
  x: number;
  y: number;
  lines: string[];
}

export interface LaidOutEdge extends GraphEdge {
  path: string;
}

export interface RoadmapLayout {
  width: number;
  height: number;
  nodes: LaidOutNode[];
  edges: LaidOutEdge[];
  /** y of the "no dependencies" label, if that section exists */
  isolatedLabelY?: number;
  connectedCount: number;
}

/** Wrap a title into at most two lines of ~22 characters. */
export function wrapTitle(title: string, max = 22, maxLines = 2): string[] {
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

const rowWidth = (n: number) => (n > 0 ? n * NODE_W + (n - 1) * H_GAP : 0);

export function layoutRoadmap(): RoadmapLayout {
  const { nodes, edges } = projectGraph();
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const preds = new Map<string, string[]>(nodes.map((n) => [n.id, []]));
  for (const e of edges) preds.get(e.to)!.push(e.from);

  const connected = new Set(edges.flatMap((e) => [e.from, e.to]));

  // Layer = longest path from a root. Detect cycles on the way.
  const layerOf = new Map<string, number>();
  const visiting = new Set<string>();
  const depth = (id: string): number => {
    if (layerOf.has(id)) return layerOf.get(id)!;
    if (visiting.has(id)) throw new Error(`Project dependency cycle through "${id}"`);
    visiting.add(id);
    const d = Math.max(-1, ...preds.get(id)!.map(depth)) + 1;
    visiting.delete(id);
    layerOf.set(id, d);
    return d;
  };
  for (const id of connected) depth(id);

  const layers: string[][] = [];
  for (const id of connected) (layers[layerOf.get(id)!] ??= []).push(id);

  const byTitle = (a: string, b: string) => byId.get(a)!.title.localeCompare(byId.get(b)!.title);
  const pos = new Map<string, number>();
  const barycenter = (id: string) => {
    const p = preds.get(id)!;
    return p.length ? p.reduce((s, q) => s + (pos.get(q) ?? 0), 0) / p.length : 0;
  };
  for (const ids of layers) {
    ids.sort((a, b) => barycenter(a) - barycenter(b) || byTitle(a, b));
    ids.forEach((id, i) => pos.set(id, i));
  }

  const isolated = nodes.filter((n) => !connected.has(n.id)).sort((a, b) => byTitle(a.id, b.id));
  const widest = Math.max(0, ...layers.map((ids) => ids.length));
  const width = Math.max(MIN_W, rowWidth(widest) + 2 * PAD);
  const cols = Math.max(1, Math.floor((width - 2 * PAD + H_GAP) / (NODE_W + H_GAP)));

  const out: LaidOutNode[] = [];
  const coords = new Map<string, { x: number; y: number }>();
  const place = (page: PageMeta & { id: string }, x: number, y: number) => {
    coords.set(page.id, { x, y });
    out.push({ id: page.id, page, x, y, lines: wrapTitle(page.title) });
  };

  let y = PAD;
  for (const ids of layers) {
    const x0 = (width - rowWidth(ids.length)) / 2;
    ids.forEach((id, i) => place(byId.get(id)!, x0 + i * (NODE_W + H_GAP), y));
    y += NODE_H + V_GAP;
  }

  let isolatedLabelY: number | undefined;
  if (isolated.length) {
    if (layers.length) y -= V_GAP / 2;
    isolatedLabelY = y + 4;
    y += 24;
    const x0 = (width - rowWidth(Math.min(cols, isolated.length))) / 2;
    isolated.forEach((n, i) => {
      place(n, x0 + (i % cols) * (NODE_W + H_GAP), y + Math.floor(i / cols) * (NODE_H + GRID_GAP));
    });
    y += Math.ceil(isolated.length / cols) * (NODE_H + GRID_GAP) - GRID_GAP;
  } else {
    y -= V_GAP;
  }
  const height = y + PAD;

  const outEdges: LaidOutEdge[] = edges.map((e) => {
    const a = coords.get(e.from)!;
    const b = coords.get(e.to)!;
    const x1 = a.x + NODE_W / 2;
    const y1 = a.y + NODE_H;
    const x2 = b.x + NODE_W / 2;
    const y2 = b.y - 6; // leave room for the arrowhead
    const c = Math.max(24, (y2 - y1) / 2);
    return { ...e, path: `M${x1},${y1} C${x1},${y1 + c} ${x2},${y2 - c} ${x2},${y2}` };
  });

  return { width, height, nodes: out, edges: outEdges, isolatedLabelY, connectedCount: connected.size };
}
