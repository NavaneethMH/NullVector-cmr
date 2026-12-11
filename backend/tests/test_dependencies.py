"""Every third-party package the app imports must be listed in requirements.txt.

The hosted API installs only requirements.txt. A package that happens to be installed locally
(through another tool) lets every local test pass while the deployed API fails to start.
"""
import ast
import re
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
# Import name -> package name, where they differ
PACKAGE_FOR = {"jwt": "pyjwt", "sklearn": "scikit-learn", "PIL": "pillow", "dotenv": "python-dotenv",
               "geoalchemy2": "geoalchemy2", "psycopg2": "psycopg2-binary", "multipart": "python-multipart"}


def test_every_imported_package_is_a_declared_requirement():
    declared = {re.split(r"[=<>\[ ]", line.strip(), maxsplit=1)[0].lower()
                for line in (BACKEND / "requirements.txt").read_text().splitlines()
                if line.strip() and not line.startswith("#")}
    missing = set()
    for py in (BACKEND / "app").rglob("*.py"):
        for node in ast.walk(ast.parse(py.read_text())):
            names = [a.name for a in node.names] if isinstance(node, ast.Import) else \
                    [node.module] if isinstance(node, ast.ImportFrom) and node.module and node.level == 0 else []
            for n in names:
                top = n.split(".")[0]
                if top == "app" or top in sys.stdlib_module_names:
                    continue
                if PACKAGE_FOR.get(top, top).lower() not in declared:
                    missing.add(f"{top} (in {py.relative_to(BACKEND)})")
    assert not missing, f"Imported but not in requirements.txt: {sorted(missing)}"
