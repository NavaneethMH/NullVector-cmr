"""
Enter TerraSentinel's API keys one question at a time.

Run it from the backend folder:
    python scripts/setup_keys.py

What it does:
  1. Asks for each key in turn and says where to get it.
  2. Hides secrets while you type (nothing is shown on screen).
  3. Checks the Copernicus keys really work by asking Copernicus for a login token.
  4. Saves everything to backend/.env, which git ignores, so keys never get committed.

Press Enter on any question to skip it and keep what is already saved.
Uses only Python's standard library, so there is nothing extra to install.
"""

import getpass
import json
import os
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

# backend/.env, next to the app folder
ENV_FILE = Path(__file__).resolve().parent.parent / ".env"

COPERNICUS_TOKEN_URL = "https://identity.dataspace.copernicus.eu/auth/realms/CDSE/protocol/openid-connect/token"


# ---------- reading and writing the .env file ----------

def read_env(path: Path) -> dict:
    """Read KEY=value lines into a dictionary. Comments and blank lines are skipped."""
    values = {}
    if path.exists():
        for line in path.read_text().splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                key, value = line.split("=", 1)
                values[key.strip()] = value.strip()
    return values


def write_env(path: Path, values: dict) -> None:
    """Write the dictionary back as KEY=value lines, readable only by you."""
    lines = [f"{key}={value}" for key, value in values.items()]
    path.write_text("\n".join(lines) + "\n")
    try:
        os.chmod(path, 0o600)  # owner can read and write; nobody else can read it
    except OSError:
        pass  # Windows ignores this, which is fine


# ---------- asking questions ----------

def ask(question: str, current: str = "", secret: bool = False) -> str:
    """Ask one question. Return the new answer, or the current value if Enter is pressed."""
    if current:
        shown = "(saved, hidden)" if secret else f"(now: {current})"
        question = f"{question} {shown}"
    prompt = f"{question}\n> "
    answer = getpass.getpass(prompt) if secret else input(prompt)
    return answer.strip() or current


def yes(question: str) -> bool:
    return input(f"{question} [y/N]\n> ").strip().lower() in ("y", "yes")


def heading(title: str, steps: list) -> None:
    print("\n" + "=" * 60)
    print(title)
    print("=" * 60)
    for number, step in enumerate(steps, start=1):
        print(f"  {number}. {step}")
    print()


# ---------- checks ----------

def test_copernicus(client_id: str, client_secret: str) -> bool:
    """Ask Copernicus for a token. Getting one back proves the id and secret are right."""
    form = urllib.parse.urlencode(
        {"grant_type": "client_credentials", "client_id": client_id, "client_secret": client_secret}
    ).encode()
    request = urllib.request.Request(COPERNICUS_TOKEN_URL, data=form, method="POST")
    try:
        with urllib.request.urlopen(request, timeout=20) as response:
            token = json.load(response).get("access_token")
            return bool(token)
    except urllib.error.HTTPError as error:
        print(f"   Copernicus said no (HTTP {error.code}). Check the id and secret were copied fully.")
    except urllib.error.URLError as error:
        print(f"   Could not reach Copernicus ({error.reason}). Check your internet connection.")
    return False


def check_service_account_file(path_text: str) -> bool:
    """A Google service-account key is a JSON file with type 'service_account' and a client_email."""
    path = Path(path_text).expanduser()
    if not path.is_file():
        print(f"   No file at {path}.")
        return False
    try:
        data = json.loads(path.read_text())
    except json.JSONDecodeError:
        print("   That file is not valid JSON.")
        return False
    if data.get("type") != "service_account" or "client_email" not in data:
        print("   That JSON file is not a service-account key (it needs type 'service_account').")
        return False
    print(f"   Looks right: service account {data['client_email']}")
    return True


# ---------- the questions, one service at a time ----------

def setup_copernicus(env: dict) -> None:
    heading(
        "1 of 2: Copernicus Data Space (Sentinel-1, -2, -5P satellite data)",
        [
            "Open https://dataspace.copernicus.eu, click the person icon (top right), then REGISTER.",
            "Fill in the form, accept the terms, and click the 'Verify email address' link they email you.",
            "Log in to the dashboard: https://shapps.dataspace.copernicus.eu/dashboard/#/account/settings",
            "Open the 'User Settings' tab, find 'OAuth clients', click Create.",
            "Type a name (e.g. terrasentinel). Pick an expiry date (safer) or 'Never expire'.",
            "Do NOT tick the single-page-app (SPA) option: this key is for the backend only.",
            "Click Create. Copy the Client ID and Client secret NOW: the secret cannot be shown again.",
        ],
    )
    if not yes("Do you have your Copernicus Client ID and secret ready?"):
        print("   Skipped. Run this script again when you have them.")
        return

    client_id = ask("Paste your Copernicus Client ID:", env.get("COPERNICUS_CLIENT_ID", ""))
    client_secret = ask("Paste your Copernicus Client secret (it stays hidden while you type):", env.get("COPERNICUS_CLIENT_SECRET", ""), secret=True)
    if not client_id or not client_secret:
        print("   Both are needed. Nothing saved for Copernicus.")
        return

    print("   Checking with Copernicus...")
    if test_copernicus(client_id, client_secret):
        print("   It works: Copernicus accepted the keys.")
    elif not yes("   The check failed. Save these keys anyway?"):
        print("   Not saved.")
        return

    env["COPERNICUS_CLIENT_ID"] = client_id
    env["COPERNICUS_CLIENT_SECRET"] = client_secret


def setup_earth_engine(env: dict) -> None:
    heading(
        "2 of 2: Google Earth Engine (optional; only needed for Earth Engine datasets)",
        [
            "Sign in at https://code.earthengine.google.com/register and register a",
            "   noncommercial (student / research) Cloud project.",
            "In https://console.cloud.google.com, open that project:",
            "   IAM & Admin > Service accounts > Create service account.",
            "Open the new service account > Keys > Add key > JSON. A .json file downloads.",
            "Keep that file private. Move it somewhere outside this project folder.",
            "In the Cloud console, enable the 'Google Earth Engine API' for the project,",
            "   and give the service account the 'Earth Engine Resource Viewer' role.",
        ],
    )
    if not yes("Do you want to set up Earth Engine now?"):
        print("   Skipped.")
        return

    path_text = ask("Type the full path to the downloaded .json key file:", env.get("GEE_SERVICE_ACCOUNT_JSON", ""))
    if path_text and check_service_account_file(path_text):
        # Save the file's location, not its contents, so the secret stays in one place
        env["GEE_SERVICE_ACCOUNT_JSON"] = str(Path(path_text).expanduser().resolve())
    else:
        print("   Not saved for Earth Engine.")


def main() -> None:
    print("TerraSentinel key setup")
    print(f"Keys are saved to {ENV_FILE}")
    print("Never paste these keys into chat, email or a git commit.")

    env = read_env(ENV_FILE)
    if not env:
        # Start from the example file so the other settings have sensible values
        env = read_env(ENV_FILE.parent / ".env.example")

    setup_copernicus(env)
    setup_earth_engine(env)

    write_env(ENV_FILE, env)
    print("\nSaved. Restart the backend so it reads the new keys:")
    print("   uvicorn app.main:app --reload")
    configured = [k for k in ("COPERNICUS_CLIENT_ID", "GEE_SERVICE_ACCOUNT_JSON") if env.get(k) and not env[k].startswith("your-")]
    print("Set up now: " + (", ".join(configured) if configured else "nothing yet"))


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\nStopped. Nothing new was saved.")
