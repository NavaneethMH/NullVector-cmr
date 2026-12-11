"""Demo data seeding.

Creates a clearly-labelled SYNTHETIC demonstration dataset across India so the
whole platform can be demonstrated offline. Site names reference real places
for familiarity, but all observations are synthetic and marked ``is_simulated``.

Real data can replace this later through the same ingestion interface.
"""

import random
from datetime import datetime, timedelta, timezone
from typing import Dict, List

from sqlalchemy.orm import Session

from app.models import (
    Dataset,
    EnvironmentalObservation,
    GroundwaterSite,
    Intervention,
    LandfillSite,
    MiningSite,
    MonitoredSite,
)
from app.modules.aqua import ml as aqua_ml
from app.modules.intelligence.scoring import risk_level_from_score
from app.modules.methane import ml as methane_ml
from app.modules.mine import ml as mine_ml
from app.services import risk_service
from app.services.site_service import _sync_geom

DEMO_DATASET = "synthetic-demo-dataset-v1"

LANDFILLS = [
    ("Deonar Landfill", "Mumbai", "Maharashtra", 19.0512, 72.9223),
    ("Ghazipur Landfill", "Delhi", "Delhi", 28.6220, 77.3190),
    ("Okhla Landfill", "Delhi", "Delhi", 28.5490, 77.2900),
    ("Bhalswa Landfill", "Delhi", "Delhi", 28.7410, 77.1610),
    ("Perungudi Dump Yard", "Chennai", "Tamil Nadu", 12.9610, 80.2420),
    ("Dhapa Landfill", "Kolkata", "West Bengal", 22.5490, 88.4140),
    ("Bhandewadi Landfill", "Nagpur", "Maharashtra", 21.1180, 79.0540),
    ("Jawaharnagar Dump", "Hyderabad", "Telangana", 17.5210, 78.5790),
    ("Achan Landfill", "Srinagar", "Jammu & Kashmir", 34.1290, 74.8010),
    ("Kodungaiyur Dump", "Chennai", "Tamil Nadu", 13.1290, 80.2810),
]

GROUNDWATER = [
    ("Ludhiana Well Cluster", "Ludhiana", "Punjab", 30.9010, 75.8573),
    ("Jodhpur Observation Well", "Jodhpur", "Rajasthan", 26.2910, 73.0210),
    ("Kolkata Arsenic Belt Well", "Kolkata", "West Bengal", 22.5720, 88.3630),
    ("Bhagalpur Ganga Well", "Bhagalpur", "Bihar", 25.2420, 86.9840),
    ("Chennai Coastal Well", "Chennai", "Tamil Nadu", 13.0800, 80.2700),
    ("Kolar Borewell", "Kolar", "Karnataka", 13.1370, 78.1350),
    ("Nagpur Aquifer Station", "Nagpur", "Maharashtra", 21.1450, 79.0880),
    ("Agra Tubewell", "Agra", "Uttar Pradesh", 27.1760, 78.0080),
    ("Raipur Monitoring Well", "Raipur", "Chhattisgarh", 21.2510, 81.6290),
    ("Faridabad Industrial Well", "Faridabad", "Haryana", 28.4080, 77.3170),
]

MINES = [
    ("Jharia Coalfield", "Jharia", "Jharkhand", 23.7410, 86.4110, "coal", "opencast"),
    ("Singrauli Mining Area", "Singrauli", "Madhya Pradesh", 24.1990, 82.6750, "coal", "opencast"),
    ("Sukinda Chromite Mine", "Sukinda", "Odisha", 20.9500, 85.9010, "chromite", "opencast"),
    ("Panchpatmali Bauxite", "Koraput", "Odisha", 18.5510, 83.2010, "bauxite", "opencast"),
    ("Bailadila Iron Ore", "Dantewada", "Chhattisgarh", 18.8510, 81.3510, "iron ore", "opencast"),
    ("Kolar Gold Fields", "Kolar", "Karnataka", 12.9530, 78.2710, "gold", "underground"),
    ("Raniganj Coalfield", "Raniganj", "West Bengal", 23.6210, 87.1210, "coal", "opencast"),
    ("Kudremukh Iron Ore", "Kudremukh", "Karnataka", 13.2510, 75.2510, "iron ore", "opencast"),
]

# Per-profile stress multipliers (0..1) drive synthetic values.
METHANE_PROFILES = [0.92, 0.88, 0.75, 0.70, 0.66, 0.60, 0.55, 0.45, 0.35, 0.30]
AQUA_PROFILES = {
    "Ludhiana Well Cluster": {"nitrate": 92, "tds": 780, "ph": 7.1},
    "Jodhpur Observation Well": {"fluoride": 2.9, "tds": 1500, "ph": 7.9},
    "Kolkata Arsenic Belt Well": {"arsenic": 0.06, "iron": 1.4, "ph": 7.2},
    "Bhagalpur Ganga Well": {"arsenic": 0.035, "iron": 0.9, "ph": 7.0},
    "Chennai Coastal Well": {"chloride": 640, "tds": 1900, "conductivity": 3100, "ph": 7.4},
    "Kolar Borewell": {"fluoride": 1.8, "tds": 950, "ph": 7.6},
    "Nagpur Aquifer Station": {"nitrate": 38, "tds": 620, "ph": 7.3},
    "Agra Tubewell": {"tds": 1200, "chloride": 320, "ph": 7.8},
    "Raipur Monitoring Well": {"iron": 1.1, "tds": 540, "ph": 6.9},
    "Faridabad Industrial Well": {"tds": 880, "chloride": 290, "nitrate": 26, "ph": 7.5},
}

INTERVENTION_LIBRARY = {
    "methane": [
        ("Field methane measurement", 150_000, 0.85),
        ("Gas collection system inspection", 500_000, 0.9),
        ("Landfill cover assessment", 300_000, 0.8),
        ("Priority monitoring", 120_000, 0.75),
        ("Methane mitigation assessment", 1_500_000, 0.95),
    ],
    "aqua": [
        ("Additional water sampling", 80_000, 0.85),
        ("Laboratory testing", 60_000, 0.9),
        ("Contamination hotspot investigation", 250_000, 0.8),
        ("Treatment suitability assessment", 400_000, 0.75),
    ],
    "mine": [
        ("Native vegetation restoration", 2_000_000, 0.85),
        ("Soil rehabilitation", 3_500_000, 0.9),
        ("Erosion control", 1_200_000, 0.8),
        ("Water management", 900_000, 0.75),
        ("Biodiversity monitoring", 350_000, 0.7),
        ("Follow-up satellite observation", 50_000, 0.65),
    ],
}


def _add_obs(db: Session, site_id: int, parameter: str, value: float, unit: str,
             observed_at: datetime, source: str, dataset_id: int) -> None:
    db.add(
        EnvironmentalObservation(
            site_id=site_id, parameter=parameter, value=round(value, 4), unit=unit,
            observed_at=observed_at, source=source, is_simulated=True, dataset_id=dataset_id,
            notes="Synthetic demonstration value - not a real measurement.",
        )
    )


def _add_interventions(db: Session, site: MonitoredSite, risk_score: float, risk_level: str,
                       rng: random.Random) -> None:
    severity = risk_score / 100.0
    library = INTERVENTION_LIBRARY[site.module]
    # Higher-risk sites get more proposed interventions.
    count = 5 if severity > 0.6 else 4 if severity > 0.35 else 3
    chosen = library[:count]
    for intervention_type, cost, effectiveness in chosen:
        benefit = round(min(100.0, risk_score * effectiveness + rng.uniform(-4, 4)), 2)
        feasibility = round(min(0.95, 0.5 + 0.35 * effectiveness + rng.uniform(-0.05, 0.05)), 3)
        urgency = round(min(0.98, severity * 0.9 + rng.uniform(0, 0.1)), 3)
        db.add(
            Intervention(
                site_id=site.id, intervention_type=intervention_type,
                description=f"Recommended for {site.name} based on {risk_level} risk assessment.",
                cost=float(cost), benefit_score=benefit, feasibility=feasibility,
                urgency=urgency, status="proposed",
            )
        )


def seed_demo_data(db: Session, reset: bool = False) -> Dict[str, int]:
    """Populate the database with the labelled demo dataset. Idempotent."""
    if reset:
        db.query(Intervention).delete()
        db.query(EnvironmentalObservation).delete()
        db.query(LandfillSite).delete()
        db.query(GroundwaterSite).delete()
        db.query(MiningSite).delete()
        from app.models import RiskAssessment

        db.query(RiskAssessment).delete()
        db.query(MonitoredSite).delete()
        db.query(Dataset).filter(Dataset.name == DEMO_DATASET).delete()
        db.commit()

    existing = db.query(MonitoredSite).count()
    if existing:
        return {"sites": existing, "created": 0, "message": "Sites already exist; use reset=true to reseed."}

    rng = random.Random(42)
    dataset = Dataset(
        name=DEMO_DATASET, source="TerraSentinel demo generator",
        license="CC0 (synthetic)", attribution="Synthetic data generated for demonstration.",
        spatial_resolution_meters=None, is_simulated=True,
        metadata_json={"description": "Offline demo dataset; site names reference real places but values are synthetic."},
    )
    db.add(dataset)
    db.flush()

    now = datetime.now(timezone.utc)
    created_sites = 0

    # ---------------------------------------------------------------- methane
    for (name, region, state, lat, lon), stress in zip(LANDFILLS, METHANE_PROFILES):
        site = MonitoredSite(name=name, module="methane", region=region, status="active",
                             description=f"Landfill monitoring site in {region}, {state}. Demo data.",
                             latitude=lat, longitude=lon)
        db.add(site)
        db.flush()
        _sync_geom(site)
        has_gas = stress < 0.5
        cover_quality = round(max(0.15, min(0.9, 1 - stress + rng.uniform(-0.1, 0.1))), 2)
        db.add(LandfillSite(
            id=site.id, operator="Municipal Corporation (demo)", area_hectares=round(20 + stress * 120, 1),
            years_operational=round(8 + stress * 25, 1),
            waste_volume_tons=round(50_000 + stress * 1_500_000, 0),
            waste_type="mixed municipal solid waste", cover_type="soil/interim" if cover_quality > 0.4 else "minimal",
            has_gas_collection=has_gas,
        ))
        base_ppb = 520 + stress * 620 + rng.uniform(-40, 40)
        features = {
            "methane_ppb": base_ppb, "wind_speed": round(rng.uniform(1.0, 4.5), 2),
            "temperature_c": round(rng.uniform(24, 38), 1), "dump_area_ha": round(20 + stress * 120, 1),
            "has_gas_collection": 1.0 if has_gas else 0.0, "cover_quality": cover_quality,
            "years_operational": round(8 + stress * 25, 1), "waste_volume_tons": round(50_000 + stress * 1_500_000, 0),
        }
        # Historical observations: 3 monthly readings trending with stress.
        for i, months_ago in enumerate((8, 5, 2)):
            observed = now - timedelta(days=months_ago * 30)
            drift = (i - 1) * stress * 40
            _add_obs(db, site.id, "CH4", base_ppb + drift, "ppb", observed, "Synthetic TROPOMI-like demo", dataset.id)
            _add_obs(db, site.id, "CH4_flux_indicator", 1.2 + stress * 3 + drift / 200, "mg/m2/h",
                     observed, "Synthetic flux indicator", dataset.id)
        pred_now = methane_ml.predict(features)
        # Prior assessment (slightly lower for rising sites, higher for improving).
        prior_delta = rng.uniform(-12, 18) * stress
        prior_score = max(5.0, min(98.0, pred_now.risk_score - prior_delta))
        risk_service.record_assessment(
            db, site.id, "methane", risk_level_from_score(prior_score),
            round(prior_score, 2), {"factors": pred_now.top_factors}, pred_now.confidence, "methane-hotspot-v0.9",
        )
        ra = risk_service.record_assessment(
            db, site.id, "methane", pred_now.risk_level, pred_now.risk_score,
            {"factors": pred_now.top_factors, "recommendations": pred_now.recommendations,
             "note": "Model estimate from site features and methane indicators; not a measured emission rate."},
            pred_now.confidence, pred_now.model_version,
        )
        db.flush()
        _add_interventions(db, site, pred_now.risk_score, pred_now.risk_level, rng)
        created_sites += 1

    # ------------------------------------------------------------ groundwater
    for (name, region, state, lat, lon) in GROUNDWATER:
        profile = AQUA_PROFILES[name]
        site = MonitoredSite(name=name, module="aqua", region=region, status="active",
                             description=f"Groundwater monitoring location in {region}, {state}. Demo data.",
                             latitude=lat, longitude=lon)
        db.add(site)
        db.flush()
        _sync_geom(site)
        db.add(GroundwaterSite(id=site.id, well_name=name, aquifer_type="alluvial/shallow",
                               depth_meters=round(rng.uniform(20, 90), 1)))
        values = {
            "pH": profile.get("ph", 7.2), "TDS": profile.get("tds", 480),
            "conductivity": profile.get("conductivity", profile.get("tds", 480) * 1.6),
            "nitrate": profile.get("nitrate", rng.uniform(4, 18)),
            "fluoride": profile.get("fluoride", rng.uniform(0.2, 0.7)),
            "arsenic": profile.get("arsenic", rng.uniform(0.001, 0.006)),
            "iron": profile.get("iron", rng.uniform(0.05, 0.3)),
            "chloride": profile.get("chloride", rng.uniform(20, 120)),
        }
        units = {"pH": "", "TDS": "mg/L", "conductivity": "uS/cm", "nitrate": "mg/L",
                 "fluoride": "mg/L", "arsenic": "mg/L", "iron": "mg/L", "chloride": "mg/L"}
        for months_ago in (7, 4, 1):
            observed = now - timedelta(days=months_ago * 30)
            for param, val in values.items():
                jitter = 0 if param == "pH" else rng.uniform(-0.06, 0.06) * abs(val)
                _add_obs(db, site.id, param, val + jitter, units[param], observed,
                         "Synthetic CGWB-like demo", dataset.id)
        model_input = {"ph": values["pH"], "tds": values["TDS"], "conductivity": values["conductivity"],
                       "nitrate": values["nitrate"], "fluoride": values["fluoride"],
                       "arsenic": values["arsenic"], "iron": values["iron"], "chloride": values["chloride"]}
        pred_now = aqua_ml.predict(model_input)
        prior_score = max(5.0, min(98.0, pred_now.risk_score + rng.uniform(-15, 15)))
        risk_service.record_assessment(
            db, site.id, "aqua", risk_level_from_score(prior_score),
            round(prior_score, 2), {"factors": pred_now.contributing}, pred_now.confidence, "aqua-risk-v0.9",
        )
        risk_service.record_assessment(
            db, site.id, "aqua", pred_now.risk_level, pred_now.risk_score,
            {"factors": pred_now.contributing, "exceeded_parameters": pred_now.exceeded_parameters,
             "recommendations": pred_now.recommendations,
             "note": "Model estimate from water-quality indicators; NOT laboratory-confirmed results."},
            pred_now.confidence, pred_now.model_version,
        )
        db.flush()
        _add_interventions(db, site, pred_now.risk_score, pred_now.risk_level, rng)
        created_sites += 1

    # ------------------------------------------------------------------- mine
    for idx, (name, region, state, lat, lon, commodity, mining_type) in enumerate(MINES):
        stress = [0.85, 0.8, 0.72, 0.55, 0.6, 0.68, 0.5, 0.4][idx]
        site = MonitoredSite(name=name, module="mine", region=region, status="active",
                             description=f"Mining area in {region}, {state}. Demo data.",
                             latitude=lat, longitude=lon)
        db.add(site)
        db.flush()
        _sync_geom(site)
        db.add(MiningSite(id=site.id, mine_name=name, commodity=commodity, mining_type=mining_type,
                          site_status="active" if stress > 0.6 else "closed"))
        ndvi_prior = round(max(0.05, 0.55 - stress * 0.3 + rng.uniform(-0.04, 0.04)), 3)
        trend = -0.10 if stress > 0.65 else rng.uniform(-0.02, 0.08)
        ndvi_current = round(max(0.02, ndvi_prior + trend), 3)
        bare = round(min(0.95, 0.25 + stress * 0.6 + rng.uniform(-0.05, 0.05)), 3)
        disturbance = round(min(0.95, 0.2 + stress * 0.55 + rng.uniform(-0.05, 0.05)), 3)
        ndwi = round(rng.uniform(-0.25, 0.1), 3)
        for months_ago, ndvi_val in ((10, ndvi_prior), (4, (ndvi_prior + ndvi_current) / 2), (1, ndvi_current)):
            observed = now - timedelta(days=months_ago * 30)
            _add_obs(db, site.id, "NDVI", ndvi_val, "index", observed, "Synthetic Sentinel-2-like demo", dataset.id)
            _add_obs(db, site.id, "NDWI", ndwi, "index", observed, "Synthetic Sentinel-2-like demo", dataset.id)
            _add_obs(db, site.id, "bare_soil_fraction", bare, "fraction", observed,
                     "Synthetic Sentinel-2-like demo", dataset.id)
        assessment = mine_ml.assess(
            ndvi_current=ndvi_current, ndwi=ndwi, bare_soil_fraction=bare,
            disturbance_fraction=disturbance, ndvi_prior=ndvi_prior,
            slope_deg=rng.uniform(5, 28), rainfall_mm=rng.uniform(600, 1400),
            years_since_closure=rng.uniform(0, 12),
        )
        prior_score = max(5.0, min(98.0, assessment.priority_score + rng.uniform(-15, 15)))
        risk_service.record_assessment(
            db, site.id, "mine", risk_level_from_score(prior_score),
            round(prior_score, 2), {"factors": assessment.factors}, assessment.confidence, "mine-regen-v0.9",
        )
        risk_service.record_assessment(
            db, site.id, "mine", assessment.priority_level, assessment.priority_score,
            {"factors": assessment.factors, "vegetation_trend": assessment.vegetation_trend,
             "degradation_level": assessment.degradation_level,
             "recommendations": assessment.recommendations,
             "note": "Spectral indicators only; does NOT prove ecological recovery."},
            assessment.confidence, assessment.model_version,
        )
        db.flush()
        _add_interventions(db, site, assessment.priority_score, assessment.priority_level, rng)
        created_sites += 1

    db.commit()
    return {"sites": created_sites, "created": created_sites, "dataset_id": dataset.id,
            "message": "Seeded labelled synthetic demo data."}