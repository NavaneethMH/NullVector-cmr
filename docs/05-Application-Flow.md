# 05 — Application Flow Document (AppFlow)

> **What this document answers:** which screens exist, and how a user moves between them. Diagrams use Mermaid, which GitHub draws automatically.

## 1. Screen list

| ID | Screen | Route |
|---|---|---|
| S0 | Welcome + mode selection | `/` |
| S1 | Overview Dashboard | `/overview` |
| S2 | AquaTrace | `/aquatrace` |
| S3 | MethaneMap | `/methanemap` |
| S4 | MineRegen | `/mineregen` |
| S5 | Optimisation | `/optimise` |
| S6 | About / Data & Limitations | `/about` |

The **top bar** (logo, module tabs, mode toggle) appears on S1–S6.

## 2. Overall navigation

```mermaid
flowchart TD
    S0[Welcome: choose Public or Technical] --> S1[Overview Dashboard]
    S1 --> S2[AquaTrace]
    S1 --> S3[MethaneMap]
    S1 --> S4[MineRegen]
    S1 --> S5[Optimisation]
    S2 <--> S3
    S3 <--> S4
    S2 --> S5
    S3 --> S5
    S4 --> S5
    S1 --> S6[Data & Limitations]
```

The mode can be switched at any time from the top bar. Switching keeps the user on the same screen and only changes what is shown.

## 3. First visit

```mermaid
flowchart TD
    A[Open site] --> B{Mode saved in this session?}
    B -- Yes --> D[Overview]
    B -- No --> C[Welcome screen: two large buttons]
    C -- I'm a resident --> P[Set mode = Public]
    C -- I'm a researcher / officer --> T[Set mode = Technical]
    P --> D
    T --> D
```

## 4. AquaTrace flow

```mermaid
flowchart TD
    A[Open AquaTrace] --> B[Map shows wells, coloured by status]
    B --> C{Mode}
    C -- Public --> D[Tap a well] --> E[Plain-language card + 'Get your water tested' advice]
    C -- Technical --> F[Tap a well] --> G[Table of all parameters, limits, units, date]
    F --> H[Choose IDW parameter and power] --> I[Estimate layer appears, labelled MODELLED]
    G --> J[Download CSV]
    B --> K{Any data?}
    K -- No --> L[Show 'No groundwater data for this area' message]
```

## 5. MethaneMap flow

```mermaid
flowchart TD
    A[Open MethaneMap] --> B[Map: landfill marker + satellite pixel outline]
    B --> C[Time-series chart with flagged days]
    C --> D{Mode}
    D -- Public --> E[Summary: 'X unusual days out of Y measured. Signal to investigate, not proof.']
    D -- Technical --> F[Method details, threshold, valid-day count, download]
    C --> G{Fewer than ~20 valid days?}
    G -- Yes --> H[Warning: 'Too few satellite observations for a reliable trend']
```

## 6. MineRegen flow

```mermaid
flowchart TD
    A[Open MineRegen] --> B[Map: mine boundary]
    B --> C[Layer switcher: NDVI before / NDVI after / Change]
    C --> D[Area statistics: loss, gain, no change in ha]
    D --> E{Mode}
    E -- Public --> F[Sentence: 'About X ha lost green cover since YEAR']
    E -- Technical --> G[Image dates, cloud %, thresholds, download]
```

## 7. Optimisation flow

```mermaid
flowchart TD
    A[Open Optimisation] --> B[Table of candidate interventions]
    B --> C[User sets budget]
    C --> D[User moves weight sliders]
    D --> E[POST /api/optimisation/allocate]
    E --> F{Anything fits the budget?}
    F -- No --> G[Message: 'No intervention fits this budget']
    F -- Yes --> H[Selected list with reasons + total cost bar]
    H --> I[Not-selected list with reasons]
    H --> J[Overview's 'Top interventions' updates]
```

## 8. Error and edge flows (apply to every screen)

| Situation | What the user sees |
|---|---|
| API unreachable | "Can't reach the server. Retry" button; the page layout stays |
| Request takes over 3 s | Loading skeleton plus the note "The server may be waking up" |
| Value missing | "Not measured" (never 0) |
| Synthetic data | Yellow banner at the top of the module: "Demo data, not real measurements" |
| Unknown route | 404 page with a link to the Overview |
