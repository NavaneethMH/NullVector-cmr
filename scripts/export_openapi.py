"""Export the OpenAPI specification to docs/openapi.json.

Usage:
    cd backend
    python ..\\scripts\\export_openapi.py
"""

import json
import os
import sys

BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "backend"))
ROOT_DIR = os.path.abspath(os.path.join(BACKEND_DIR, ".."))
sys.path.insert(0, BACKEND_DIR)

from app.main import app  # noqa: E402


def main() -> None:
    spec = app.openapi()
    out_path = os.path.join(ROOT_DIR, "docs", "openapi.json")
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(spec, f, indent=2)
    print(f"Wrote {out_path} ({len(spec.get('paths', {}))} paths)")


if __name__ == "__main__":
    main()