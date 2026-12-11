"""Seed the TerraSentinel demo dataset.

Usage (Windows):
    cd backend
    python ..\\scripts\\seed_demo.py [--reset]
"""

import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "backend")))

from app.database.session import SessionLocal  # noqa: E402
from app.services.seed_service import seed_demo_data  # noqa: E402


def main() -> None:
    reset = "--reset" in sys.argv
    db = SessionLocal()
    try:
        result = seed_demo_data(db, reset=reset)
        print(result)
    finally:
        db.close()


if __name__ == "__main__":
    main()