---
layout: /src/layouts/PageLayout.astro
title: "Injection Moulding"
description: "Molten plastic forced into a closed mould under high pressure. The default process for detailed thin-walled parts, and the most expensive to tool."
category: "Manufacturing"
tags: ["Plastics", "Moulding", "Injection Moulding"]
---

## Process

1. Plastic melts in a heated barrel (screw or plunger).
2. Injected through nozzle, sprue, runner, and gate into a closed mould.
3. Held under packing pressure while it cools and shrinks.
4. Mould opens, ejector pins push the part out.

Cycle 10–120 s. Cooling time scales with wall thickness squared.

## Pressures

| Where | Typical |
| --- | --- |
| Injection, at the nozzle | 1,000–2,500 bar industrial |
| Cavity | 250–600 bar; more for thin walls and stiff melts |
| Precious Plastic plunger machines | 44–70 bar |

The cavity sees 30–50 % of injection pressure; the rest is lost in nozzle, runner, and gate. Peak cavity pressure is often during packing, not filling.

## Clamping force

Melt pressure pushes the mould halves apart. The clamp must hold them shut:

```
F = cavity pressure × projected area
```

- Projected area: part plus runners projected onto the parting plane. Depth is irrelevant.
- Rule of thumb: 0.3–0.8 t/cm² (2–5 t/in²). Set 10–20 % above calculated. Excess clamp crushes vents and causes burn marks.
- Clamp and injection are separate units. Tonnage does not affect injection time. Injection time = shot volume ÷ injection rate.

At 400 bar: bottle cap 7 cm² → 3 t. Phone case 110 cm² → 45 t. 300 × 200 mm box 600 cm² → 240 t.

## Tooling

- Hardened steel for production (10⁵–10⁶ shots); aluminium for prototypes (10³–10⁴).
- Hot runners and multiple gates shorten flow paths. Side-actions form undercuts. Cooling channels set cycle time.
- Every wall needs 1–2° draft. Tough-box tools run six to seven figures.

## Strengths

- Fine detail, snap-fits, ribs, threads, inserts.
- Walls 1–4 mm, tight tolerances, any thermoplastic.
- Lowest part cost at volume.

## Limits

- Highest tooling cost and lead time.
- Clamp scales with footprint; large parts need 1,000–2,500 t presses (tough boxes: PP copolymer; Systainer: ABS).
- Warp on large flat walls, especially PP. Sink marks over ribs and bosses.

## Workshop scale

- Plunger machines melt by conduction: shot ≤ ~350 cm³, uneven melt, low pressure. Screw machines plasticize by shear: larger, consistent shots.
- Low pressure is what makes bolted aluminium moulds work: 50 cm² × 44 bar ≈ 2 t.
- A 20 t shop press as clamp frame holds ~150 cm² at 100–150 bar cavity (thick-walled, easy-flow, centre-gated parts).
- Practical DIY ceiling: ~10 × 10 cm parts. Larger: [structural foam](structural-foam-moulding.md), [rotational moulding](rotational-moulding.md), [sheet fabrication](sheet-fabrication.md).

| Machine | Shot | Injection pressure | Heating | Drive |
| --- | --- | --- | --- | --- |
| [Precious Plastic v3](https://community.preciousplastic.com/library/work-with-the-injection-machine) | 150 cm³ | 44 bar | ~1.2 kW, 10–15 min warm-up | hand lever |
| [CE community version](https://newbazar.preciousplastic.com/machines/injection/injection-fully-built/injection-arbor-press-drive-ce-certified-community-version/) | 115 g | 70 bar | 880 W | lever |
| [AURORA build](https://bazar.preciousplastic.com/machines/injection/injection-fully-built/injection-machine-arbor-press-aurora-tested/) | 175 cm³ | — | 1,250 W | lever |
| [Injector Pro](https://polyvora.io/products/injector-v4-x) | 350 cm³ | 500 bar | — | air-over-hydraulic, ~$3,650 |

Building a high-pressure machine means building a small industrial one: hardened barrel and plunger, hydraulic injection cylinder and power pack, PID heating zones, tie-bar clamp with thick platens, interlocked guard. A used 15–25 t industrial machine is usually cheaper and safer.
