# 07 — Demo Script & Judge Q&A

## 4-minute demo flow

| Time | Show | Say |
|---|---|---|
| 0:00 | Title | "Environmental agencies monitor water, air and land separately. Nobody helps them decide what to fix first with a limited budget." |
| 0:30 | Overview page | "TerraSentinel puts three environmental checks on one map, each in its own units." |
| 1:00 | AquaTrace | Click a red well. "Nitrate is 52 mg/L against a 45 mg/L limit. This is an observed value. The coloured area between wells is an estimate, and it is labelled as one." |
| 1:40 | MineRegen | Before/after/change images. "About X hectares lost green cover." |
| 2:10 | MethaneMap | Time series. "These days are unusually high for this area. The satellite pixel is about 5 by 7 km, so this is a signal to investigate, not proof of a leak." |
| 2:40 | Optimisation | Change the budget, then a weight slider. Show the list changing. "With ₹50 lakh, this is the best set of actions, and here is why each one was chosen." |
| 3:20 | Toggle to Public mode | "A resident sees the same results in plain language." |
| 3:40 | Close | "One platform. Connected environmental intelligence. Prioritised action." |

## Hard questions you should expect

| Question | Honest answer |
|---|---|
| Where do the costs and impact numbers come from? | "Team estimates from [source]. They're labelled as assumptions, and the user can change the weights. With real agency cost data, the same engine works." |
| Can TROPOMI see a single landfill? | "Not reliably. The pixels are about 5.5 × 7 km. We present it as an area-level anomaly. Higher-resolution sensors would be the next step." |
| Why not ML for water quality? | "Safety is defined by the BIS limits, so a rule is exact. ML would make sense for predicting values at unsampled places, which we do with IDW for now." |
| Is your data real? | Say exactly which parts are real and which are synthetic. **Never bluff this.** |
| Isn't MCDA just a universal score? | "It scores *actions* on urgency, impact, confidence and feasibility, not pollution levels. The weights are visible and adjustable." |
| How does this scale to all of India? | "Precomputed for 3 sites today. Scaling needs automated satellite pipelines and a spatial database. That's our roadmap, not something we claim to have built." |

## Backup plan

- Record a screen video of the working demo at hour 22.
- Keep the mock JSON build working offline in case the deployment or Wi-Fi fails.
