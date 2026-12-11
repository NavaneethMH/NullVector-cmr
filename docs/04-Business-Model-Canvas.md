# 04 — Business Model Canvas (BMC)

> **What this document answers:** who would pay for TerraSentinel, why, and how it would sustain itself.
>
> **Caution:** Every block below is a **hypothesis**. None has been tested with a real customer. Section 3 lists what would prove or disprove each one.

## 1. The canvas

| Block | Content |
|---|---|
| **1. Customer segments** | **Paying:** (a) municipal corporations / urban local bodies managing landfills; (b) state pollution control boards; (c) mining companies needing reclamation monitoring for compliance and reporting; (d) environmental consultancies; (e) CSR teams funding environmental projects. **Free users:** residents, NGOs, students and researchers. |
| **2. Value propositions** | **Agencies:** one view across water, air and land, plus a transparent, budget-aware ranking of actions. **Mining firms:** low-cost, repeatable vegetation-recovery evidence from satellite data. **CSR teams:** evidence for choosing and reporting on projects. **Citizens:** plain-language local environmental information. |
| **3. Channels** | Pilot with one municipal body or a university; hackathon and incubator networks; government innovation challenges; academic papers and conference demos; a free public web app for awareness. |
| **4. Customer relationships** | Pilot partnerships (co-designing with officers); per-region onboarding and training; a community and open-data relationship with researchers. |
| **5. Revenue streams** | (a) Annual subscription per region for agencies; (b) paid custom analysis or reports for mining companies and consultancies; (c) grants and CSR funding for the public version; (d) government tenders. |
| **6. Key resources** | Data pipelines and analysis code; domain knowledge (hydrogeology, remote sensing); access to public datasets; the team's development skills. |
| **7. Key activities** | Building and maintaining data pipelines; validating results against field data; developing the prioritisation engine; onboarding pilot partners. |
| **8. Key partners** | Public data providers (ESA Copernicus, USGS, CGWB/India-WRIS); a university environmental science department (validation); a pilot municipal body or pollution control board; water-testing labs (field verification). |
| **9. Cost structure** | Cloud hosting and storage; developer time; domain-expert time for validation; field verification (lab tests); sales and onboarding for government buyers. |

## 2. Unfair advantage (the claim to defend)

Most tools monitor **one** domain. TerraSentinel's claimed difference is **cross-domain intervention prioritisation with visible evidence quality**.

**Weakness of this claim:** the prioritisation is only as good as the cost and impact estimates fed into it. Without real cost data from a partner agency, the advantage is mostly a user-interface advantage, which is easy to copy.

## 3. Riskiest assumptions and how to test them

| # | Assumption | Why it might be wrong | Cheapest test |
|---|---|---|---|
| H1 | Agencies want a cross-domain view | Water, landfill and mining are often handled by **different departments** that do not share budgets | Interview 3–5 officers: "Who decides between a water project and a landfill project?" |
| H2 | Agencies will pay a subscription | Government buying is slow and tender-based; free tools may be expected | Ask a pilot partner what procurement route they would use |
| H3 | Mining firms will pay for recovery monitoring | They may already use consultants or in-house GIS teams | Talk to one reclamation or ESG manager |
| H4 | Public data is good enough | Groundwater data is sparse; methane resolution is coarse | Already partly checked by the MVP data checks |
| H5 | Citizens will use it | Low awareness; no reason to return regularly | Measure repeat visits on the free version |

**H1 is the most dangerous.** If no single budget-holder spans all three domains, the central "cross-domain prioritisation" feature has no buyer. A possible fallback is to sell to bodies that do span domains, such as district administrations or CSR funds.

## 4. Simple revenue logic (illustrative, not a forecast)

```
Annual revenue = (number of paying regions × subscription price) + custom analysis projects + grants
```

No prices are given here because we have no market data. Do **not** present invented revenue figures to judges.
