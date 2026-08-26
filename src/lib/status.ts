// Visual tone per project status, shared by StatusPill and the projects
// filter bar. Unknown statuses fall back to the default blue.
const tones: Record<string, string> = {
  "In Progress": "text-blue bg-blue/10",
  Design: "text-navy bg-light-blue/25",
  Planning: "text-navy bg-orange/20",
  Idea: "text-muted bg-border",
};

export function statusTone(status: string): string {
  return tones[status] ?? "text-blue bg-blue/10";
}

/** Solid fill for a status, for SVG and other non-Tailwind contexts. */
export function statusFill(status: string | undefined): string {
  switch (status) {
    case "In Progress":
      return "var(--brand-primary-blue)";
    case "Design":
      return "var(--brand-light-blue)";
    case "Planning":
      return "var(--brand-accent-amber)";
    case "Idea":
      return "var(--brand-muted)";
    default:
      return "var(--brand-sky-blue)";
  }
}
