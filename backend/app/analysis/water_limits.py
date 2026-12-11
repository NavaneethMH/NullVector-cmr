from typing import Any, Dict, List, Optional, Tuple

# BIS IS 10500:2012 drinking-water limits
BIS_LIMITS: Dict[str, Dict[str, Any]] = {
    "ph": {"min": 6.5, "max": 8.5, "unit": ""},
    "tds": {"acceptable": 500.0, "permissible": 2000.0, "unit": "mg/L"},
    "nitrate": {"acceptable": 45.0, "permissible": 45.0, "unit": "mg/L"},
    "fluoride": {"acceptable": 1.0, "permissible": 1.5, "unit": "mg/L"},
    "arsenic": {"acceptable": 0.01, "permissible": 0.01, "unit": "mg/L"},
    "lead": {"acceptable": 0.01, "permissible": 0.01, "unit": "mg/L"},
}

STATUS_ORDER = {
    "NOT_MEASURED": 0,
    "WITHIN": 1,
    "ABOVE_ACCEPTABLE": 2,
    "ABOVE_PERMISSIBLE": 3,
}


def check_parameter(param: str, value: Optional[float]) -> Dict[str, Any]:
    if value is None:
        return {"parameter": param, "value": None, "status": "NOT_MEASURED"}

    if param == "ph":
        status = "WITHIN" if 6.5 <= value <= 8.5 else "ABOVE_PERMISSIBLE"
        return {
            "parameter": "ph",
            "value": value,
            "acceptable": "6.5-8.5",
            "permissible": "6.5-8.5",
            "status": status,
        }

    limits = BIS_LIMITS[param]
    acc = limits["acceptable"]
    perm = limits["permissible"]
    if value > perm:
        status = "ABOVE_PERMISSIBLE"
    elif value > acc:
        status = "ABOVE_ACCEPTABLE"
    else:
        status = "WITHIN"

    return {
        "parameter": param,
        "value": value,
        "acceptable": acc,
        "permissible": perm,
        "status": status,
    }


def evaluate_well(values: Dict[str, Optional[float]]) -> Tuple[List[Dict[str, Any]], str, str]:
    flags: List[Dict[str, Any]] = []
    worst = "NOT_MEASURED"
    exceeded_params: List[str] = []

    for param in BIS_LIMITS:
        val = values.get(param)
        flag = check_parameter(param, val)
        flags.append(flag)
        st = flag["status"]
        if STATUS_ORDER[st] > STATUS_ORDER[worst]:
            worst = st
        if st in ("ABOVE_ACCEPTABLE", "ABOVE_PERMISSIBLE"):
            exceeded_params.append(param.upper() if param in ("ph", "tds") else param.capitalize())

    if worst == "ABOVE_PERMISSIBLE":
        names = ", ".join(exceeded_params)
        summary = f"{names} at this well is above the safe drinking limit. Get your water tested at a recognised lab."
    elif worst == "ABOVE_ACCEPTABLE":
        names = ", ".join(exceeded_params)
        summary = f"{names} at this well is above the acceptable level. Test your household water to be sure."
    elif worst == "WITHIN":
        summary = "Measured parameters at this well are within drinking-water limits. Test your own water to be sure."
    else:
        summary = "No water quality measurements are available for this well."

    return flags, worst, summary
