#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Construit des jeux offline (comme ABC-Map) pour :
  - Open-Meteo Archive  (normales + séries + extrêmes)
  - NASA POWER          (rayonnement / ETP climatologie)
  - Open-Meteo Climate  (projections CMIP, optionnel)

Usage (depuis ARD_Kaolack_Climat) :
  python scripts/build_offline_apis.py                  # tout (lent, respect quota)
  python scripts/build_offline_apis.py --only region    # région seule
  python scripts/build_offline_apis.py --sources nasa   # NASA uniquement
  python scripts/build_offline_apis.py --sources archive --years 20
  python scripts/build_offline_apis.py --resume         # saute les fichiers déjà présents

Les fichiers sont écrits dans :
  data/openmeteo/<id>_<years>y.json
  data/nasa/<id>.json
  data/climate/<id>_<model>.json

Le dashboard les lit en priorité (sans API).
"""
from __future__ import annotations

import argparse
import json
import math
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
POINTS = json.loads((ROOT / "data" / "points.json").read_text(encoding="utf-8"))
OUT_OM = ROOT / "data" / "openmeteo"
OUT_NASA = ROOT / "data" / "nasa"
OUT_CLIM = ROOT / "data" / "climate"
UA = "ARD-Kaolack-OfflineBuilder/1.0"
# Jeu principal (compatible Archive ERA5)
DAILY = (
    "temperature_2m_mean,temperature_2m_max,temperature_2m_min,"
    "precipitation_sum,"
    "wind_speed_10m_mean,wind_speed_10m_max,"
    "shortwave_radiation_sum,"
    "relative_humidity_2m_mean,relative_humidity_2m_max,relative_humidity_2m_min"
)
# Fallback si une variable est refusée par l’API
DAILY_FALLBACK = (
    "temperature_2m_mean,temperature_2m_max,temperature_2m_min,"
    "precipitation_sum,wind_speed_10m_max,shortwave_radiation_sum"
)
# Unités : T °C · pluie mm · vent km/h (10 m) · rayonnement MJ/m² · HR %
# Pas de vent min à 2 m dans Open-Meteo Archive (vent standard = 10 m).

for d in (OUT_OM, OUT_NASA, OUT_CLIM):
    d.mkdir(parents=True, exist_ok=True)


def http_json(url: str, timeout: int = 120, retries: int = 4):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
    last = None
    for attempt in range(retries):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            body = e.read().decode("utf-8", errors="replace") if e.fp else ""
            if e.code == 429:
                wait = 15 * (attempt + 1)
                print(f"  [429] pause {wait}s…")
                time.sleep(wait)
                last = RuntimeError("Quota journalier atteint (429). Relancez demain avec --resume.")
                continue
            raise RuntimeError(f"HTTP {e.code}: {body[:200]}") from e
        except Exception as e:
            last = e
            time.sleep(3 * (attempt + 1))
    raise RuntimeError(str(last) if last else "Échec réseau")


def avg(vals):
    v = [x for x in vals if x is not None and not (isinstance(x, float) and math.isnan(x))]
    return sum(v) / len(v) if v else None


def monthly_normals(daily):
    """Normales mensuelles multi-variables."""
    keys = [
        "tmean", "tmax", "tmin", "prec",
        "wmean", "wmax", "wmin", "swrad", "rhmean", "rhmax", "rhmin",
    ]
    by = []
    for _ in range(12):
        d = {k: [] for k in keys}
        d["years"] = set()
        d["rain"] = 0
        by.append(d)

    times = daily.get("time") or []
    def get(name, i):
        arr = daily.get(name)
        if not arr or i >= len(arr):
            return None
        return arr[i]

    for i, t in enumerate(times):
        m = int(t[5:7]) - 1
        y = int(t[0:4])
        by[m]["years"].add(y)
        for src, dst in [
            ("temperature_2m_mean", "tmean"),
            ("temperature_2m_max", "tmax"),
            ("temperature_2m_min", "tmin"),
            ("wind_speed_10m_mean", "wmean"),
            ("wind_speed_10m_max", "wmax"),
            ("wind_speed_10m_min", "wmin"),
            ("shortwave_radiation_sum", "swrad"),
            ("relative_humidity_2m_mean", "rhmean"),
            ("relative_humidity_2m_max", "rhmax"),
            ("relative_humidity_2m_min", "rhmin"),
        ]:
            v = get(src, i)
            if v is not None:
                by[m][dst].append(v)
        p = get("precipitation_sum", i)
        if p is not None:
            by[m]["prec"].append(p)
            if p >= 1:
                by[m]["rain"] += 1

    def r1(x):
        return None if x is None else round(x, 1)
    def r0(x):
        return None if x is None else round(x)

    out = {}
    out["tmean"] = [r1(avg(x["tmean"])) for x in by]
    out["tmax"] = [r1(avg(x["tmax"])) for x in by]
    out["tmin"] = [r1(avg(x["tmin"])) for x in by]
    out["precip"] = [r0(sum(x["prec"]) / max(1, len(x["years"]))) if x["prec"] else None for x in by]
    out["rainy"] = [r0(x["rain"] / max(1, len(x["years"]))) for x in by]
    out["wind_mean"] = [r1(avg(x["wmean"])) for x in by]
    out["wind_max"] = [r1(avg(x["wmax"])) for x in by]
    out["wind_min"] = [r1(avg(x["wmin"])) for x in by]
    out["swrad"] = [r1(avg(x["swrad"])) for x in by]  # MJ/m²/j
    out["rh_mean"] = [r0(avg(x["rhmean"])) for x in by]
    out["rh_max"] = [r0(avg(x["rhmax"])) for x in by]
    out["rh_min"] = [r0(avg(x["rhmin"])) for x in by]
    out["units"] = {
        "tmean": "°C", "tmax": "°C", "tmin": "°C",
        "precip": "mm/mois", "rainy": "j/mois",
        "wind_mean": "km/h", "wind_max": "km/h", "wind_min": "km/h",
        "swrad": "MJ/m²/j",
        "rh_mean": "%", "rh_max": "%", "rh_min": "%",
    }
    out["labels_fr"] = {
        "tmean": "Température moyenne (2 m)",
        "tmax": "Température maximale (2 m)",
        "tmin": "Température minimale (2 m)",
        "wind_mean": "Vitesse moyenne du vent (10 m)",
        "wind_max": "Vitesse maximale du vent (10 m)",
        "wind_min": "Vitesse minimale du vent (10 m)",
        "swrad": "Somme du rayonnement en ondes courtes",
        "rh_mean": "Humidité relative moyenne (2 m)",
        "rh_max": "Humidité relative maximale (2 m)",
        "rh_min": "Humidité relative minimale (2 m)",
        "precip": "Précipitations",
        "rainy": "Jours pluvieux (≥ 1 mm)",
    }
    return out


def annual_series(daily):
    years = {}
    times = daily.get("time") or []
    def get(name, i):
        arr = daily.get(name)
        if not arr or i >= len(arr):
            return None
        return arr[i]
    for i, t in enumerate(times):
        y = t[0:4]
        years.setdefault(y, {
            "t": [], "tmax": [], "tmin": [], "p": [],
            "w": [], "rh": [], "sw": [],
        })
        for src, dst in [
            ("temperature_2m_mean", "t"),
            ("temperature_2m_max", "tmax"),
            ("temperature_2m_min", "tmin"),
            ("wind_speed_10m_mean", "w"),
            ("relative_humidity_2m_mean", "rh"),
            ("shortwave_radiation_sum", "sw"),
        ]:
            v = get(src, i)
            if v is not None:
                years[y][dst].append(v)
        p = get("precipitation_sum", i)
        if p is not None:
            years[y]["p"].append(p)
    labels = sorted(years.keys())
    def r1(x):
        return None if x is None else round(x, 1)
    def r0(x):
        return None if x is None else round(x)
    return {
        "labels": labels,
        "t": [r1(avg(years[y]["t"])) for y in labels],
        "tmax": [r1(avg(years[y]["tmax"])) for y in labels],
        "tmin": [r1(avg(years[y]["tmin"])) for y in labels],
        "p": [r0(sum(years[y]["p"])) if years[y]["p"] else None for y in labels],
        "wind": [r1(avg(years[y]["w"])) for y in labels],
        "rh": [r0(avg(years[y]["rh"])) for y in labels],
        "swrad": [r1(avg(years[y]["sw"])) for y in labels],
    }


def extremes_from_daily(daily):
    times = daily.get("time") or []
    tmax = daily.get("temperature_2m_max") or []
    prec = daily.get("precipitation_sum") or []
    by = {}
    for i, t in enumerate(times):
        y = t[0:4]
        by.setdefault(y, {"heat": 0, "dry": 0, "xp": 0})
        if i < len(tmax) and tmax[i] is not None and tmax[i] >= 40:
            by[y]["heat"] += 1
        if i < len(prec) and prec[i] is not None and prec[i] < 1:
            by[y]["dry"] += 1
        if i < len(prec) and prec[i] is not None and prec[i] >= 20:
            by[y]["xp"] += 1
    years = sorted(by.keys())
    n = max(1, len(years))
    return {
        "heatDays": round(sum(by[y]["heat"] for y in years) / n),
        "dryDays": round(sum(by[y]["dry"] for y in years) / n),
        "extremePrecipDays": round(sum(by[y]["xp"] for y in years) / n),
        "heatSeries": [{"year": int(y), "value": by[y]["heat"]} for y in years],
        "drySeries": [{"year": int(y), "value": by[y]["dry"]} for y in years],
        "xpSeries": [{"year": int(y), "value": by[y]["xp"]} for y in years],
        "nYears": len(years),
        "note": "Calculé offline depuis Open-Meteo Archive (Tmax≥40°C, sec<1mm, pluie≥20mm).",
    }


def build_archive(pt, years, resume=True, sleep_s=3.0):
    out = OUT_OM / f"{pt['id']}_{years}y.json"
    if resume and out.exists():
        print(f"  [skip] {out.name}")
        return True
    end = date.today() - timedelta(days=10)
    try:
        start = end.replace(year=end.year - years)
    except ValueError:
        start = end - timedelta(days=365 * years)
    params = urllib.parse.urlencode({
        "latitude": pt["lat"], "longitude": pt["lon"],
        "start_date": start.isoformat(), "end_date": end.isoformat(),
        "daily": DAILY, "timezone": "auto",
    })
    url = "https://archive-api.open-meteo.com/v1/archive?" + params
    print(f"  Archive {pt['name']} {years}y …", flush=True)
    try:
        raw = http_json(url)
    except Exception as e1:
        print(f"  ! tentative complète échouée: {e1}", flush=True)
        print(f"  → nouvel essai avec variables réduites…", flush=True)
        params2 = urllib.parse.urlencode({
            "latitude": pt["lat"], "longitude": pt["lon"],
            "start_date": start.isoformat(), "end_date": end.isoformat(),
            "daily": DAILY_FALLBACK, "timezone": "auto",
        })
        url2 = "https://archive-api.open-meteo.com/v1/archive?" + params2
        raw = http_json(url2)
    daily = raw.get("daily") or {}
    normals = monthly_normals(daily)
    annual = annual_series(daily)
    extremes = extremes_from_daily(daily)
    payload = {
        "id": pt["id"],
        "name": pt["name"],
        "level": pt["level"],
        "lat": pt["lat"],
        "lon": pt["lon"],
        "source": "Open-Meteo Archive (ERA5)",
        "period": {"start": start.isoformat(), "end": end.isoformat(), "years": years},
        "normals": normals,
        "annual": annual,
        "extremes": extremes,
        "fetched_at": date.today().isoformat(),
    }
    out.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    time.sleep(sleep_s)
    return True


def build_nasa(pt, resume=True, sleep_s=2.0):
    out = OUT_NASA / f"{pt['id']}.json"
    if resume and out.exists():
        print(f"  [skip] {out.name}")
        return True
    params = urllib.parse.urlencode({
        "parameters": "ALLSKY_SFC_SW_DWN,EVPTRNS,T2M,PRECTOTCORR",
        "community": "AG",
        "longitude": pt["lon"],
        "latitude": pt["lat"],
        "format": "JSON",
    })
    url = "https://power.larc.nasa.gov/api/temporal/climatology/point?" + params
    print(f"  NASA {pt['name']} …")
    raw = http_json(url, timeout=90)
    payload = {
        "id": pt["id"],
        "name": pt["name"],
        "level": pt["level"],
        "lat": pt["lat"],
        "lon": pt["lon"],
        "source": "NASA POWER climatology",
        "raw": raw,
        "fetched_at": date.today().isoformat(),
    }
    out.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    time.sleep(sleep_s)
    return True


def build_climate(pt, model="MRI_AGCM3_2_S", resume=True, sleep_s=4.0):
    out = OUT_CLIM / f"{pt['id']}_{model}.json"
    if resume and out.exists():
        print(f"  [skip] {out.name}")
        return True
    print(f"  Climate {pt['name']} {model} …")
    parts = {}
    for label, start, end in [
        ("hist", "2011-01-01", "2020-12-31"),
        ("fut", "2041-01-01", "2050-12-31"),
    ]:
        params = urllib.parse.urlencode({
            "latitude": pt["lat"], "longitude": pt["lon"],
            "start_date": start, "end_date": end,
            "models": model,
            "daily": "temperature_2m_mean,precipitation_sum",
        })
        url = "https://climate-api.open-meteo.com/v1/climate?" + params
        try:
            parts[label] = http_json(url, timeout=180)
            time.sleep(sleep_s)
        except Exception as e:
            print(f"  ! {label}: {e}")
            parts[label] = None
    payload = {
        "id": pt["id"],
        "name": pt["name"],
        "model": model,
        "source": "Open-Meteo Climate API",
        "hist": parts.get("hist"),
        "fut": parts.get("fut"),
        "fetched_at": date.today().isoformat(),
    }
    out.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    return True


def write_catalogues():
    om = sorted(OUT_OM.glob("*.json"))
    nasa = sorted(OUT_NASA.glob("*.json"))
    clim = sorted(OUT_CLIM.glob("*.json"))
    cat = {
        "openmeteo": [p.name for p in om],
        "nasa": [p.name for p in nasa],
        "climate": [p.name for p in clim],
        "points": len(POINTS),
        "note": "Jeux offline pour le dashboard ARD Kaolack",
    }
    (ROOT / "data" / "offline_catalogue.json").write_text(
        json.dumps(cat, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print("Catalogue:", cat)


def main():
    try:
        sys.stdout.reconfigure(line_buffering=True)
        sys.stderr.reconfigure(line_buffering=True)
    except Exception:
        pass
    ap = argparse.ArgumentParser(
        description="Construction des jeux offline ARD Kaolack (NASA / Open-Meteo / Climate)"
    )
    ap.add_argument("--sources", default="archive,nasa", help="archive,nasa,climate (csv)")
    ap.add_argument("--years", type=int, default=30)
    ap.add_argument("--only", choices=["region", "all"], default="all")
    ap.add_argument("--resume", action="store_true", default=True)
    ap.add_argument("--no-resume", action="store_true")
    ap.add_argument("--sleep", type=float, default=3.0)
    args = ap.parse_args()
    print("=" * 60, flush=True)
    print("  ARD Kaolack — Construction jeux offline", flush=True)
    print("  Dossier :", ROOT, flush=True)
    print("=" * 60, flush=True)
    if not (ROOT / "data" / "points.json").exists():
        print("ERREUR: data/points.json introuvable.", flush=True)
        print("Le zip doit etre extrait ENTIEREMENT.", flush=True)
        print("Dossier attendu :", ROOT / "data" / "points.json", flush=True)
        sys.exit(1)
    resume = not args.no_resume
    sources = [s.strip() for s in args.sources.split(",") if s.strip()]

    pts = POINTS
    if args.only == "region":
        pts = [p for p in POINTS if p["level"] == "region"]

    print(f"Points: {len(pts)} | sources={sources} | years={args.years}")
    ok, fail = 0, 0
    for pt in pts:
        try:
            if "archive" in sources:
                build_archive(pt, args.years, resume=resume, sleep_s=args.sleep)
            if "nasa" in sources:
                build_nasa(pt, resume=resume, sleep_s=max(1.5, args.sleep * 0.7))
            if "climate" in sources:
                build_climate(pt, resume=resume, sleep_s=max(4.0, args.sleep))
            ok += 1
        except Exception as e:
            fail += 1
            print(f"  ERREUR {pt['name']}: {e}")
            if "429" in str(e) or "Quota" in str(e):
                print("Arrêt : quota atteint. Relancez plus tard avec --resume.")
                break
    write_catalogues()
    print(f"Terminé — ok={ok} fail={fail}")


if __name__ == "__main__":
    main()
