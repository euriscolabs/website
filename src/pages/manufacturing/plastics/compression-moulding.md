---
layout: /src/layouts/PageLayout.astro
title: "Compression Moulding"
description: "A charge pressed in a heated mould. Sheets, bowls, thermoset parts, recycled flake, and thick-walled shells at workshop scale."
category: "Manufacturing"
tags: ["Plastics", "Moulding", "Recycling"]
---

## Process

1. Charge placed in an open heated mould: flake, pellets, a preform, or a sheet blank.
2. Press closes the mould; material flows to fill.
3. Cured (thermoset) or cooled (thermoplastic), then demoulded.

No gate, no runner. The melt is already in the cavity, so flow length is centimetres and pressure is an order of magnitude below injection.

## Numbers

- Industrial thermosets (SMC, BMC): 50–150 bar, 150–170 °C, cycles of minutes.
- Thermoplastic flake in a hot mould, slow close: 5–30 bar. A 300 × 200 mm shell with flange (~620 cm²) needs 10–20 t.
- Sheet and flake pressing (Precious Plastic sheet press, bowls): 2–20 bar.
- Walls 3–30 mm. Both surfaces tool-defined: ±0.5–1 % dimensions, ribs possible.
- Industrial fast variant (GMT, LFT): charge preheated, pressed into a cool mould, one-minute cycles. Needs higher pressure and short flows; shallow panels only.

## Limits

- Draft on the core (1–2°): the part shrinks onto it. No undercuts. Coarse detail. Flash at the parting line unless the mould has a shear edge.
- The whole mould heats and cools each cycle: 20–40 min for a thick-walled shell.
- Charge weight must be held to ±2 %. Flake traps air: breathe the press or pull a vacuum. Wet flake makes steam voids; dry at 80 °C.
- Pressing a flat blank into a deep box wrinkles at the corners, like deep-drawing sheet metal. Melt flake in the cavity instead.

## Workshop setup

- Press: 20–30 t H-frame. Check daylight (~450 mm for a 150 mm-deep shell) and ram stroke (≥150 mm). Thick steel platens spread the ram load. Hand pump gives the slow close that keeps pressure low; hold pressure through cooling.
- Heating: aluminium platens with 2–3 kW cartridge heaters, PID control, thermocouples in the mould, insulation boards to the press. Oven preheat works for a first test only.
- Temperature: PP 190–210 °C, HDPE 180–200 °C. A 5 mm layer of flake melts through in 10–15 min once the mould is hot.
- Cooling: under pressure, to below ~80 °C before demoulding. Fans or water channels speed it up at the cost of warp. Two moulds alternating halves the cycle.
- Mould: matched aluminium dies (6082, 7075), radii ≥ wall thickness, shear edge, corner vents. Plan ejection: pins through the core or a compressed-air port; the part grips the core as it shrinks.

## Materials

Thermosets (phenolic, polyester SMC), PP, HDPE, mixed recycled polyolefins.

## Parts

Sheets, bowls, trays, coasters, electrical housings, automotive panels (GMT), case and drawer shells.

## Workshop scale

Core Precious Plastic process and the best match for thick-walled shells from shredder flake: no pellets, no powder, 20 t of force. Sheets feed [sheet fabrication](sheet-fabrication.md); features come from [hybrid](hybrid-moulding.md) feature injection or welded-on parts.
