#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Précalcul des profils climatiques Kaolack (à lancer hors heures de pointe / la nuit).
Remplit server/cache/ pour que le public n'attende pas Open-Meteo.

Usage (depuis ARD_Kaolack_Climat) :
  python scripts/precompute.py
"""

from __future__ import annotations

import json
import sys
import time
import urllib.parse
import urllib.request
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "server"))
from app import cache_set, http_get_json  # noqa: E402

# Même arbre que js/config.js
TREE = {
    "region": {"name": "Région de Kaolack", "lat": 14.16, "lon": -16.07},
    "points": [
        ("Région", "Kaolack", 14.16, -16.07),
        ("Kaolack", "Kaolack", 14.152, -16.075),
        ("Kaolack", "Dya", 14.18, -16.12),
        ("Kaolack", "Ndramé Escale", 13.95, -15.85),
        ("Kaolack", "Keur Baka", 14.05, -16.20),
        ("Kaolack", "Latmingué", 14.25, -16.00),
        ("Kaolack", "Thiomby", 14.10, -15.95),
        ("Guinguinéo", "Guinguinéo", 14.27, -15.95),
        ("Guinguinéo", "Fass", 14.35, -15.88),
        ("Guinguinéo", "Mbadakhoune", 14.20, -15.80),
        ("Guinguinéo", "Ndiago", 14.40, -15.92),
        ("Nioro du Rip", "Nioro du Rip", 13.75, -15.78),
        ("Nioro du Rip", "Médina Sabakh", 13.70, -15.60),
        ("Nioro du Rip", "Paoskoto", 13.85, -15.70),
        ("Nioro du Rip", "Wack Ngouna", 13.65, -15.90),
        ("Nioro du Rip", "Keur Maba Diakhou", 13.80, -15.55),
    ],
}

YEARS_LIST = [10, 20, 30]
DAILY = "temperature_2m_max,temperature_2m_min,temperature_2m_mean,precipitation_sum"


def archive_one(lat, lon, years):
    end = date.today() - timedelta(days=10)
    try:
        start = end.replace(year=end.year - years)
    except ValueError:
        start = end - timedelta(days=365 * years)
    key = f"arch|{lat}|{lon}|{start.isoformat()}|{end.isoformat()}|{DAILY}"
    params = urllib.parse.urlencode({
        "latitude": lat, "longitude": lon,
        "start_date": start.isoformat(), "end_date": end.isoformat(),
        "daily": DAILY, "timezone": "auto",
    })
    url = "https://archive-api.open-meteo.com/v1/archive?" + params
    data = http_get_json(url)
    cache_set("archive", key, data)
    return key


def nasa_one(lat, lon):
    key = f"nasa|{lat}|{lon}"
    params = urllib.parse.urlencode({
        "parameters": "ALLSKY_SFC_SW_DWN,EVPTRNS,T2M,PRECTOTCORR",
        "community": "AG", "longitude": lon, "latitude": lat, "format": "JSON",
    })
    url = "https://power.larc.nasa.gov/api/temporal/climatology/point?" + params
    data = http_get_json(url, timeout=90)
    cache_set("nasa", key, data)
    return key


def main():
    print("Précalcul ARD Kaolack — patience (quota Open-Meteo côté serveur)")
    ok, fail = 0, 0
    for dept, name, lat, lon in TREE["points"]:
        for years in YEARS_LIST:
            try:
                print(f"  Archive {name} {years}a …", end=" ", flush=True)
                archive_one(lat, lon, years)
                print("OK")
                ok += 1
            except Exception as e:
                print("FAIL", e)
                fail += 1
            time.sleep(1.5)
        try:
            print(f"  NASA {name} …", end=" ", flush=True)
            nasa_one(lat, lon)
            print("OK")
            ok += 1
        except Exception as e:
            print("FAIL", e)
            fail += 1
        time.sleep(1.0)
    print(f"Terminé : {ok} OK, {fail} échecs")
    print("Relancer le serveur : python server/app.py")


if __name__ == "__main__":
    main()
