# 10 — UI/UX Specification

> **What this document answers:** how the app looks and behaves for the user: layout, components, colours, text style and states.

## 1. Design principles

1. **Honest first.** Every number shows where it came from (evidence badge). Uncertainty is visible, not hidden in a footnote.
2. **Same page, two depths.** Public and Technical modes share one layout. Technical mode *adds* detail; it never changes the facts.
3. **Map-centred.** Location is how users think about environmental issues.
4. **Plain words for the public.** No unexplained units or acronyms in Public mode.
5. **Colour is never the only signal.** Always pair it with text or an icon.

## 2. Layout

### Desktop (≥ 1024 px)
```
┌───────────────────────────────────────────────────────────────┐
│ TerraSentinel  Overview  AquaTrace  MethaneMap  MineRegen     │
│                Optimise            [ Public | Technical ]     │  ← Top bar (56 px)
├───────────────────────────────────────┬───────────────────────┤
│                                       │ Side panel (380 px)   │
│                                       │ - Summary             │
│              MAP                      │ - Evidence badge      │
│                                       │ - Details / chart     │
│                                       │ - (Technical) table   │
├───────────────────────────────────────┴───────────────────────┤
│ Legend + data source line                                     │
└───────────────────────────────────────────────────────────────┘
```

### Mobile (< 768 px)
- The top bar collapses into a menu button; the mode toggle stays visible.
- The map is shown full width; the side panel becomes a **bottom sheet** that the user drags up.

## 3. Screens

| Screen | Key elements |
|---|---|
| Welcome | Logo, one-line purpose, two large buttons: "I'm a resident" / "I'm a researcher or officer". A small link: "What data does this use?" |
| Overview | Three module cards (each in its own units), a "Top interventions" card, and a small map with all 3 sites |
| AquaTrace | Map of wells; side panel with the selected well; (Technical) parameter dropdown, IDW power slider, data table, CSV download |
| MethaneMap | Map with landfill marker and satellite pixel outline; side panel with time-series chart; valid-days counter |
| MineRegen | Map with boundary; layer switcher (Before / After / Change) and opacity slider; area statistics bars |
| Optimise | Budget input (₹), four weight sliders, a selected list, a not-selected list, and a budget-used bar |
| About | Data sources, methods, limitations, and the team |

## 4. Components

| Component | Description |
|---|---|
| `TopBar` | Navigation tabs + `ModeToggle` |
| `ModeToggle` | Two-option segmented control. `aria-pressed` on the active option. |
| `EvidenceBadge` | A small pill showing the class (e.g. "OBSERVED"). Click or tap to reveal source, date, coverage and limitations. |
| `SyntheticBanner` | A full-width yellow bar: "Demo data — not real measurements". |
| `StatusChip` | Icon + word: ✓ Within limit / ! Above acceptable / ✕ Above permissible / – Not measured |
| `SummaryCard` | Module name, 1–2 key numbers, evidence badge, "Open" link |
| `MapView` | Leaflet map with an OpenStreetMap base layer |
| `LayerSwitcher` | Radio buttons for raster overlays + opacity slider |
| `LoadingState` | Grey skeleton blocks; after 3 s the text "Server may be waking up…" |
| `ErrorState` | Message + Retry button |
| `EmptyState` | "No data available for this area" + a short reason |

## 5. Colour system

Choose palettes that stay distinguishable for colour-blind users. **Avoid red-vs-green as the only contrast.**

| Use | Colours | Notes |
|---|---|---|
| Brand / primary | Deep teal `#0F766E` | Buttons, active tab |
| Text | `#111827` on `#FFFFFF` | Contrast well above 4.5:1 |
| Water status | Within `#2563EB` (blue) · Above acceptable `#F59E0B` (amber) · Above permissible `#B91C1C` (dark red) · Not measured `#9CA3AF` (grey) | Always shown together with a `StatusChip` icon |
| NDVI | A sequential brown → yellow → green ramp | Lower = less vegetation |
| NDVI change | Loss `#B45309` (brown/orange) · No change `#D1D5DB` (light grey) · Gain `#0E7490` (teal-blue) | **Not** red/green |
| Methane chart | Line `#374151`; anomaly points `#B91C1C` with a ▲ marker | Shape and colour together |
| Synthetic banner | Background `#FEF3C7`, text `#78350F` | |

Check every final colour pair with a contrast checker.

## 6. Typography
- Font: the system font stack (fast, no download): `-apple-system, Segoe UI, Roboto, sans-serif`
- Sizes: body 16 px, small 14 px, card numbers 28 px bold, page title 24 px
- Numbers in tables: tabular figures (`font-variant-numeric: tabular-nums`) so columns line up

## 7. Content rules (writing style)

| Public mode ✔ | Avoid ✘ |
|---|---|
| "Nitrate at this well is above the safe drinking limit." | "NO₃⁻ = 52 mg/L > 45 mg/L (BIS)" |
| "Unusual methane levels were seen on 4 days. This is a reason to check, not proof of a leak." | "4 anomalies detected (IF, c=0.05)" |
| "About 120 hectares lost green cover since 2019." | "ΔNDVI < −0.2 over 1205 px" |

Rules:
- Never say "safe" for a household. Say "the nearest wells are within limits; test your own water to be sure."
- Never say "emission", "leak" or "polluter" about a specific landfill. Say "unusual reading in this area".
- Every public result ends with **one clear next step** (e.g. "Get your water tested at a recognised lab").

## 8. Public vs Technical: what changes

| Element | Public | Technical |
|---|---|---|
| Summary sentence | ✔ | ✔ |
| Evidence badge | ✔ (class only, tap for more) | ✔ (expanded by default) |
| Raw values and units | ✘ | ✔ |
| Method parameters (IDW power, z-score threshold) | ✘ | ✔ editable where allowed |
| Data tables | ✘ | ✔ |
| Download buttons | ✘ | ✔ |
| Limitations text | Short (one line) | Full |

## 9. Interaction details
- The map zooms to the site automatically when a module opens.
- Hovering a well (desktop) shows a tooltip; tapping (mobile) opens the bottom sheet.
- Optimisation updates **300 ms after** the user stops moving a slider (debounce), not on every pixel of movement.
- The selected mode is saved in `sessionStorage`.

## 10. Accessibility checklist (WCAG 2.1 AA)
- [ ] All interactive elements reachable with the Tab key, with a visible focus ring
- [ ] Map markers also listed in a table (Technical) or list (Public), because maps are hard for screen readers
- [ ] Images and charts have text alternatives (the summary sentence works for this)
- [ ] Text contrast ≥ 4.5:1
- [ ] Touch targets ≥ 44 × 44 px on mobile
- [ ] Status is never shown by colour alone
