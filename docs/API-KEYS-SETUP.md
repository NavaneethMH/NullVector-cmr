# Getting the satellite API keys

## First: what needs a key and what does not

| Thing | Needs a key? |
|---|---|
| Satellite picture on the maps (EOX Sentinel-2 cloudless) | No |
| Street labels and the dark map (CARTO) | No |
| 3D terrain heights (AWS terrain tiles) | No |
| Downloading new Sentinel-1 / -2 / -5P data (Copernicus) | **Yes** |
| Earth Engine datasets (Google) | Yes, but optional |

So the maps already work with no keys. You only need keys to fetch new satellite data.

> **Warning: entering keys does not download data yet.**
> `POST /api/live/trigger` marks a job **COMPLETED** as soon as the Copernicus keys exist, but it does not download anything yet. So a "completed" job does not mean new data arrived. Fix that before you show it to anyone as real ingestion.

## Rules for keys

- Never paste a key into a chat, an issue, or a commit.
- Keys live only in `backend/.env`. Git ignores that file.
- If a key leaks, delete it on the website and make a new one.

## Key 1: Copernicus Data Space (free)

1. Open https://dataspace.copernicus.eu, click the person icon (top right), then **REGISTER**.
2. Fill in the form. Then click the "Verify email address" link in the email they send you.
3. Log in to the dashboard: https://shapps.dataspace.copernicus.eu/dashboard/#/account/settings
4. Open **User Settings**, find **OAuth clients**, and click **Create**.
5. Type a name, for example `terrasentinel`. Then pick an expiry date (safer) or "Never expire".
6. Do **not** tick the single-page-app (SPA) option.
7. Click **Create**. Copy the **Client ID** and **Client secret** now. The secret is never shown again.

## Key 2: Google Earth Engine (optional)

1. Register a noncommercial (student) Cloud project at https://code.earthengine.google.com/register.
2. In https://console.cloud.google.com, open that project.
3. Go to **IAM & Admin → Service accounts → Create service account**.
4. Open the new account, then go to **Keys → Add key → JSON**. A `.json` file downloads. Keep it outside the project folder.
5. Enable the **Google Earth Engine API** for the project.
6. Give the service account the **Earth Engine Resource Viewer** role.

## Enter the keys (the script asks one question at a time)

```bash
cd backend
python scripts/setup_keys.py
```

The script works like this:

- Before each question it shows the steps above.
- It hides the secret while you type.
- It tests the Copernicus key with Copernicus itself, then saves the keys to `backend/.env`.
- Press Enter on any question to keep the value you saved before.

Then restart the backend so it reads the new keys:

```bash
uvicorn app.main:app --reload
```
