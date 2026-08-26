---
layout: /src/layouts/PageLayout.astro
title: "Design for Moulding"
description: "Part design rules that cut pressure, clamp force, and tooling complexity."
category: "Manufacturing"
tags: ["Plastics", "Moulding", "Design"]
---

## Footprint

- Clamp force = cavity pressure × projected area. Footprint is the lever that reaches workshop scale.
- Split large parts: shell plus base, wall panels, or grid units assembled on a common base.
- 300 × 200 mm box at 400 bar: 240 t. Same box thick-walled, easy-flow, centre-gated at 120 bar: ~70 t. One 150 × 100 mm unit at 100 bar: ~15 t.

## Wall thickness

- Fill pressure scales roughly with 1/thickness². 2 → 3 mm halves it; 2 → 4 mm cuts it 3–4×.
- Cooling time scales with thickness². 4 mm cools ~4× slower than 2 mm.
- PP sweet spot 2.5–3.5 mm. Keep thickness uniform; transitions gradual.
- Ribs 50–60 % of wall thickness to avoid sink. Core out bosses.

## Flow

- Pressure scales with flow length. Gate at the centre of the largest face; hide the vestige inside a boss or post.
- Multiple gates shorten paths but add weld lines.
- Flow length to wall thickness ratio for PP: ≤ ~150–250.
- High-MFI grades (PP 20–40) and hotter melt and mould lower pressure further.

## Draft and undercuts

- Draft: 1–2° injection (0.5° minimum on polished walls; textured needs more), 3–5° thermoforming and rotational moulding.
- Undercuts need side-actions or collapsible cores. Prefer through-slots formed by core-to-cavity shut-offs, or separate inserted parts.
- Internal grids that assume parallel walls must budget for draft: 1° over 150 mm is 2.6 mm per side.

## Corners and shrinkage

- Inside radius ≥ 0.5 × wall; outside radius = inside + wall.
- Shrinkage: PP 1.5–2.5 %, HDPE 2–3 %, ABS 0.5 %. Large flat walls warp; add ribs and cool evenly.

## Material

- PP copolymer for impact; PP homopolymer is brittle when cold. ABS for rigidity. HDPE for chemical resistance and welding.
