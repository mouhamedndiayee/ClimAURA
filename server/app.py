#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Serveur ARD Kaolack — Dashboard climatique
------------------------------------------
- Sert les fichiers statiques
- Proxy + cache court
- Packs offline versionnables : data/nasa, data/openmeteo, data/climate
  (création auto si absent, jamais d’écrasement / doublon)
- Au premier accès de la journée : préremplissage léger du cache

Lancement :
  python server/app.py
  → http://localhost:8080/
"""

from __future__ import annotations

import hashlib
import json
import os
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, timedelta
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE_DIR = Path(__file__).resolve().parent / "cache"
CACHE_DIR.mkdir(parents=True, exist_ok=True)
STAMP_FILE = CACHE_DIR / "_warmup_day.txt"

PORT = int(os.environ.get("PORT", "8080"))
HOST = os.environ.get("HOST", "0.0.0.0")

TTL = {
    "archive": 7 * 24 * 3600,
    "forecast": 6 * 3600,
    "climate": 30 * 24 * 3600,
    "nasa": 30 * 24 * 3600,
}

UA = "ARD-Kaolack-Climat/1.0 (plateforme-ARD)"

# Points à précharger (alignés sur js/config.js)
WARMUP_POINTS = [
    ("Région", 14.16, -16.07),
    ("Kaolack", 14.152, -16.075),
    ("Dya", 14.18, -16.12),
    ("Ndramé Escale", 13.95, -15.85),
    ("Keur Baka", 14.05, -16.20),
    ("Latmingué", 14.25, -16.00),
    ("Thiomby", 14.10, -15.95),
    ("Guinguinéo", 14.27, -15.95),
    ("Fass", 14.35, -15.88),
    ("Mbadakhoune", 14.20, -15.80),
    ("Ndiago", 14.40, -15.92),
    ("Nioro du Rip", 13.75, -15.78),
    ("Médina Sabakh", 13.70, -15.60),
    ("Paoskoto", 13.85, -15.70),
    ("Wack Ngouna", 13.65, -15.90),
    ("Keur Maba Diakhou", 13.80, -15.55),
]
WARMUP_YEARS = [20]  # léger : le multi-horizon se charge à la demande
DAILY_ARCH = "temperature_2m_mean,temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_mean,wind_speed_10m_max,shortwave_radiation_sum,relative_humidity_2m_mean,relative_humidity_2m_max,relative_humidity_2m_min"

_warmup_lock = threading.Lock()
_warmup_running = False
_warmup_status = {"state": "idle", "done": 0, "total": 0, "message": ""}


def cache_path(kind: str, key: str) -> Path:
    h = hashlib.sha256(key.encode("utf-8")).hexdigest()[:40]
    return CACHE_DIR / f"{kind}_{h}.json"


def cache_get(kind: str, key: str):
    p = cache_path(kind, key)
    if not p.exists():
        return None
    try:
        data = json.loads(p.read_text(encoding="utf-8"))
        if time.time() - data.get("_cached_at", 0) > TTL.get(kind, 86400):
            return None
        return data.get("payload")
    except Exception:
        return None


def cache_set(kind: str, key: str, payload):
    p = cache_path(kind, key)
    blob = {"_cached_at": time.time(), "key": key, "payload": payload}
    p.write_text(json.dumps(blob, ensure_ascii=False), encoding="utf-8")


# ---------------------------------------------------------------------------
# Packs offline structurés (comme data/abcmap/) — versionnables plateforme
# ---------------------------------------------------------------------------
DATA_DIR = ROOT / "data"
PACK_NASA = DATA_DIR / "nasa"
PACK_OM = DATA_DIR / "openmeteo"
PACK_CLIM = DATA_DIR / "climate"
for _d in (PACK_NASA, PACK_OM, PACK_CLIM):
    _d.mkdir(parents=True, exist_ok=True)

_POINTS = None


def load_points():
    global _POINTS
    if _POINTS is not None:
        return _POINTS
    p = DATA_DIR / "points.json"
    if p.exists():
        try:
            _POINTS = json.loads(p.read_text(encoding="utf-8"))
            return _POINTS
        except Exception:
            pass
    _POINTS = []
    return _POINTS


def resolve_point(lat, lon):
    """Associe lat/lon au point catalogue (id stable pour le nom de fichier)."""
    try:
        lat_f, lon_f = float(lat), float(lon)
    except (TypeError, ValueError):
        return None
    best, best_d = None, 1e9
    for pt in load_points():
        try:
            d = abs(pt["lat"] - lat_f) + abs(pt["lon"] - lon_f)
        except Exception:
            continue
        if d < best_d:
            best_d, best = d, pt
    if best is not None and best_d < 0.08:
        return best
    # point ad hoc
    return {
        "id": f"pt_{lat_f:.3f}_{lon_f:.3f}".replace(".", "p").replace("-", "m"),
        "name": f"{lat_f:.3f},{lon_f:.3f}",
        "level": "point",
        "lat": lat_f,
        "lon": lon_f,
    }


def pack_path_nasa(pt):
    return PACK_NASA / f"{pt['id']}.json"


def pack_path_archive(pt, years):
    return PACK_OM / f"{pt['id']}_{int(years)}y.json"


def pack_path_climate(pt, model):
    safe = str(model).replace("/", "_")
    return PACK_CLIM / f"{pt['id']}_{safe}.json"


def pack_read(path: Path):
    if not path.exists():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return None


def pack_write_if_absent(path: Path, payload: dict) -> bool:
    """Écrit le pack seulement s'il n'existe pas encore (évite les doublons / écrasements)."""
    if path.exists():
        return False
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    sys.stderr.write(f"[pack] enregistré {path.relative_to(ROOT)}\n")
    return True


def _avg(vals):
    v = [x for x in vals if x is not None]
    return sum(v) / len(v) if v else None


def archive_to_pack(pt, years, start, end, daily_raw):
    """Normalise une réponse Archive en pack offline (même schéma que build_offline_apis)."""
    daily = (daily_raw or {}).get("daily") or daily_raw or {}
    times = daily.get("time") or []
    by = []
    for _ in range(12):
        by.append({"tmean": [], "tmax": [], "tmin": [], "prec": [], "rain": 0, "years": set(),
                   "wmean": [], "wmax": [], "swrad": [], "rhmean": [], "rhmax": [], "rhmin": []})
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
            ("temperature_2m_mean", "tmean"), ("temperature_2m_max", "tmax"),
            ("temperature_2m_min", "tmin"), ("wind_speed_10m_mean", "wmean"),
            ("wind_speed_10m_max", "wmax"), ("shortwave_radiation_sum", "swrad"),
            ("relative_humidity_2m_mean", "rhmean"), ("relative_humidity_2m_max", "rhmax"),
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
    normals = {
        "tmean": [r1(_avg(x["tmean"])) for x in by],
        "tmax": [r1(_avg(x["tmax"])) for x in by],
        "tmin": [r1(_avg(x["tmin"])) for x in by],
        "precip": [r0(sum(x["prec"]) / max(1, len(x["years"]))) if x["prec"] else None for x in by],
        "rainy": [r0(x["rain"] / max(1, len(x["years"]))) for x in by],
        "wind_mean": [r1(_avg(x["wmean"])) for x in by],
        "wind_max": [r1(_avg(x["wmax"])) for x in by],
        "swrad": [r1(_avg(x["swrad"])) for x in by],
        "rh_mean": [r0(_avg(x["rhmean"])) for x in by],
        "rh_max": [r0(_avg(x["rhmax"])) for x in by],
        "rh_min": [r0(_avg(x["rhmin"])) for x in by],
    }
    years_map = {}
    for i, t in enumerate(times):
        y = t[0:4]
        years_map.setdefault(y, {"t": [], "p": []})
        v = get("temperature_2m_mean", i)
        if v is not None:
            years_map[y]["t"].append(v)
        p = get("precipitation_sum", i)
        if p is not None:
            years_map[y]["p"].append(p)
    labels = sorted(years_map.keys())
    annual = {
        "labels": labels,
        "t": [r1(_avg(years_map[y]["t"])) for y in labels],
        "p": [r0(sum(years_map[y]["p"])) if years_map[y]["p"] else None for y in labels],
    }
    return {
        "id": pt["id"],
        "name": pt.get("name"),
        "level": pt.get("level"),
        "lat": pt.get("lat"),
        "lon": pt.get("lon"),
        "source": "pack-offline",
        "period": {"start": start, "end": end, "years": int(years)},
        "normals": normals,
        "annual": annual,
        "fetched_at": date.today().isoformat(),
        "raw_daily": daily_raw if isinstance(daily_raw, dict) and "daily" in daily_raw else {"daily": daily},
    }




def http_get_json(url: str, timeout: int = 120):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
    last_err = None
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            body = e.read().decode("utf-8", errors="replace") if e.fp else ""
            if e.code == 429:
                last_err = RuntimeError(
                    "Les données climatiques sont temporairement limitées. Réessayez plus tard ou demain."
                )
                time.sleep(3 * (attempt + 1))
                continue
            raise RuntimeError(f"HTTP {e.code}: {body[:200]}") from e
        except Exception as e:
            last_err = e
            time.sleep(1.5 * (attempt + 1))
    raise RuntimeError(str(last_err) if last_err else "Échec réseau")


def proxy_archive(qs: dict):
    lat, lon = qs.get("latitude"), qs.get("longitude")
    start, end = qs.get("start_date"), qs.get("end_date")
    daily = qs.get("daily") or DAILY_ARCH
    pt = resolve_point(lat, lon)
    # années approximatives
    years = 30
    try:
        years = max(1, int(end[:4]) - int(start[:4]))
    except Exception:
        pass
    # 1) pack offline
    if pt:
        pack = pack_read(pack_path_archive(pt, years))
        if not pack:
            # essayer années proches
            for y in (years, 30, 20, 10, 40, 50):
                pack = pack_read(pack_path_archive(pt, y))
                if pack:
                    break
        if pack:
            # renvoyer forme API-compatible si raw présent, sinon synthétique
            if pack.get("raw_daily"):
                return pack["raw_daily"], True
            # reconstruire un minimal daily-less payload for client offline path
            return {
                "latitude": pt.get("lat"),
                "longitude": pt.get("lon"),
                "daily": None,
                "pack_normals": pack.get("normals"),
                "pack_annual": pack.get("annual"),
                "pack_period": pack.get("period"),
            }, True
    key = f"arch|{lat}|{lon}|{start}|{end}|{daily}"
    cached = cache_get("archive", key)
    if cached is not None:
        return cached, True
    params = urllib.parse.urlencode({
        "latitude": lat, "longitude": lon,
        "start_date": start, "end_date": end,
        "daily": daily, "timezone": qs.get("timezone") or "auto",
    })
    data = http_get_json("https://archive-api.open-meteo.com/v1/archive?" + params)
    cache_set("archive", key, data)
    if pt:
        try:
            pack_payload = archive_to_pack(pt, years, start, end, data)
            pack_write_if_absent(pack_path_archive(pt, years), pack_payload)
        except Exception as e:
            sys.stderr.write(f"[pack] archive normalize error: {e}\n")
    return data, False


def proxy_forecast(qs: dict):
    lat, lon = qs.get("latitude"), qs.get("longitude")
    key = f"fc|{lat}|{lon}|{qs.get('forecast_days', '14')}"
    cached = cache_get("forecast", key)
    if cached is not None:
        return cached, True
    params = urllib.parse.urlencode({
        "latitude": lat, "longitude": lon,
        "daily": qs.get("daily") or "temperature_2m_max,temperature_2m_min,precipitation_sum",
        "forecast_days": qs.get("forecast_days") or "14",
        "timezone": qs.get("timezone") or "Africa/Dakar",
    })
    data = http_get_json("https://api.open-meteo.com/v1/forecast?" + params)
    cache_set("forecast", key, data)
    return data, False



def proxy_climate(qs: dict):
    lat, lon = qs.get("latitude"), qs.get("longitude")
    models_try = [
        qs.get("models") or "MRI_AGCM3_2_S",
        "MRI_AGCM3_2_S",
        "EC_Earth3P_HR",
        "CMCC_CM2_VHR4",
        "MPI_ESM1_2_XR",
        "FGOALS_f3_H",
    ]
    seen = set()
    models = []
    for m in models_try:
        if m and m not in seen:
            seen.add(m)
            models.append(m)
    start, end = qs.get("start_date"), qs.get("end_date")
    daily = qs.get("daily") or "temperature_2m_mean,precipitation_sum"
    pt = resolve_point(lat, lon)
    last_err = None
    for model in models:
        if pt:
            pack = pack_read(pack_path_climate(pt, model))
            pack_matches_request = pack and str(pack.get("start", "")) == str(start) and str(pack.get("end", "")) == str(end)
            if pack_matches_request and (pack.get("raw") or pack.get("hist") or pack.get("daily")):
                # préférer payload API brut uniquement pour la période demandée
                if pack.get("raw"):
                    return pack["raw"], True
                return pack, True
        key = f"clim|{lat}|{lon}|{model}|{start}|{end}"
        cached = cache_get("climate", key)
        if cached is not None:
            return cached, True
        params = urllib.parse.urlencode({
            "latitude": lat, "longitude": lon,
            "start_date": start, "end_date": end,
            "models": model,
            "daily": daily,
        })
        try:
            data = http_get_json("https://climate-api.open-meteo.com/v1/climate?" + params, timeout=180)
            cache_set("climate", key, data)
            if pt:
                pack_write_if_absent(pack_path_climate(pt, model), {
                    "id": pt["id"],
                    "name": pt.get("name"),
                    "model": model,
                    "lat": pt.get("lat"),
                    "lon": pt.get("lon"),
                    "start": start,
                    "end": end,
                    "source": "pack-offline",
                    "raw": data,
                    "fetched_at": date.today().isoformat(),
                })
            return data, False
        except Exception as e:
            last_err = e
            sys.stderr.write(f"[climate] modèle {model}: {e}\n")
            time.sleep(1)
    raise RuntimeError(
        "Projections climatiques temporairement indisponibles. "
        "Réessayez plus tard — le reste du profil reste utilisable."
    ) from last_err


def proxy_nasa(qs: dict):
    lat, lon = qs.get("latitude"), qs.get("longitude")
    pt = resolve_point(lat, lon)
    # 1) pack offline structuré
    if pt:
        pack = pack_read(pack_path_nasa(pt))
        if pack and pack.get("raw"):
            return pack["raw"], True
    key = f"nasa|{lat}|{lon}"
    cached = cache_get("nasa", key)
    if cached is not None:
        return cached, True
    params = urllib.parse.urlencode({
        "parameters": qs.get("parameters") or "ALLSKY_SFC_SW_DWN,EVPTRNS,T2M,PRECTOTCORR",
        "community": "AG", "longitude": lon, "latitude": lat, "format": "JSON",
    })
    data = http_get_json(
        "https://power.larc.nasa.gov/api/temporal/climatology/point?" + params, timeout=90
    )
    cache_set("nasa", key, data)
    # 3) enregistrer pack offline si absent (pas de doublon)
    if pt:
        pack_write_if_absent(pack_path_nasa(pt), {
            "id": pt["id"],
            "name": pt.get("name"),
            "level": pt.get("level"),
            "lat": pt.get("lat"),
            "lon": pt.get("lon"),
            "source": "pack-offline",
            "raw": data,
            "fetched_at": date.today().isoformat(),
        })
    return data, False


def _already_warmed_today() -> bool:
    if not STAMP_FILE.exists():
        return False
    try:
        return STAMP_FILE.read_text(encoding="utf-8").strip() == date.today().isoformat()
    except Exception:
        return False


def _mark_warmed_today():
    STAMP_FILE.write_text(date.today().isoformat(), encoding="utf-8")



def _warmup_worker():
    global _warmup_running, _warmup_status
    # Uniquement la région + 20 ans pour ne pas saturer Open-Meteo
    points = [WARMUP_POINTS[0]]  # Région
    years_list = [20]
    total = len(points) * (len(years_list) + 1)
    _warmup_status = {
        "state": "running",
        "done": 0,
        "total": total,
        "message": "Préremplissage léger du cache (région)…",
    }
    end = date.today() - timedelta(days=10)
    ok, fail = 0, 0
    rate_limited = False
    try:
        for name, lat, lon in points:
            if rate_limited:
                break
            for years in years_list:
                if rate_limited:
                    break
                try:
                    try:
                        start = end.replace(year=end.year - years)
                    except ValueError:
                        start = end - timedelta(days=365 * years)
                    qs = {
                        "latitude": str(lat), "longitude": str(lon),
                        "start_date": start.isoformat(), "end_date": end.isoformat(),
                        "daily": DAILY_ARCH, "timezone": "auto",
                    }
                    proxy_archive(qs)
                    ok += 1
                    time.sleep(2.5)
                except Exception as e:
                    fail += 1
                    msg = str(e)
                    sys.stderr.write(f"[warmup] archive {name}: {msg}\n")
                    if "limité" in msg.lower() or "429" in msg or "limit" in msg.lower():
                        rate_limited = True
                        _warmup_status["message"] = "Quota fournisseur atteint — warmup interrompu"
                _warmup_status["done"] = ok + fail
            if rate_limited:
                break
            try:
                proxy_nasa({"latitude": str(lat), "longitude": str(lon)})
                ok += 1
                time.sleep(1.5)
            except Exception as e:
                fail += 1
                sys.stderr.write(f"[warmup] nasa {name}: {e}\n")
            _warmup_status["done"] = ok + fail
        _warmup_status = {
            "state": "done",
            "done": ok + fail,
            "total": total,
            "message": f"Warmup terminé ({ok} OK, {fail} échecs)" + (" — quota limité" if rate_limited else ""),
        }
        sys.stderr.write(f"[warmup] terminé — {ok} OK, {fail} échecs\n")
    finally:
        _mark_warmed_today()  # ne pas relancer toute la journée
        _warmup_running = False


def maybe_start_warmup(force: bool = False):
    """Déclenche le préremplissage une fois par jour calendaire (arrière-plan)."""
    global _warmup_running
    if not force and _already_warmed_today():
        return False
    with _warmup_lock:
        if _warmup_running:
            return False
        if not force and _already_warmed_today():
            return False
        _warmup_running = True
    t = threading.Thread(target=_warmup_worker, name="cache-warmup", daemon=True)
    t.start()
    sys.stderr.write("[warmup] démarrage automatique (premier push du jour)\n")
    return True


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def log_message(self, fmt, *args):
        sys.stderr.write("[%s] %s\n" % (self.log_date_time_string(), fmt % args))

    def _json(self, code: int, obj, extra_headers=None):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "public, max-age=60")
        self.send_header("Access-Control-Allow-Origin", "*")
        if extra_headers:
            for k, v in extra_headers.items():
                self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_GET(self):
        # Premier hit HTTP de la journée → warmup en arrière-plan
        maybe_start_warmup(force=False)

        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        qs = {k: v[0] for k, v in urllib.parse.parse_qs(parsed.query).items()}

        if path == "/api/health":
            n_cache = len(list(CACHE_DIR.glob("*.json")))
            return self._json(200, {
                "ok": True,
                "cache_files": n_cache,
                "warmup": dict(_warmup_status),
                "warmed_today": _already_warmed_today(),
                "packs": {
                    "nasa": len(list(PACK_NASA.glob("*.json"))),
                    "openmeteo": len(list(PACK_OM.glob("*.json"))),
                    "climate": len(list(PACK_CLIM.glob("*.json"))),
                },
            })

        if path == "/api/warmup":
            started = maybe_start_warmup(force=True)
            return self._json(200, {
                "started": started,
                "warmup": dict(_warmup_status),
                "warmed_today": _already_warmed_today(),
                "packs": {
                    "nasa": len(list(PACK_NASA.glob("*.json"))),
                    "openmeteo": len(list(PACK_OM.glob("*.json"))),
                    "climate": len(list(PACK_CLIM.glob("*.json"))),
                },
            })

        try:
            if path == "/api/archive":
                data, hit = proxy_archive(qs)
                return self._json(200, data, {"X-Cache": "HIT" if hit else "MISS"})
            if path == "/api/forecast":
                data, hit = proxy_forecast(qs)
                return self._json(200, data, {"X-Cache": "HIT" if hit else "MISS"})
            if path == "/api/climate":
                data, hit = proxy_climate(qs)
                return self._json(200, data, {"X-Cache": "HIT" if hit else "MISS"})
            if path == "/api/nasa":
                data, hit = proxy_nasa(qs)
                return self._json(200, data, {"X-Cache": "HIT" if hit else "MISS"})
        except Exception as e:
            msg = str(e)
            code = 503 if ("limité" in msg.lower() or "429" in msg or "limit" in msg.lower() or "indisponible" in msg.lower()) else 502
            return self._json(code, {"error": True, "message": msg})

        if path == "/favicon.ico":
            self.send_response(204)
            self.end_headers()
            return
        if path == "/":
            self.path = "/index.html"
        return super().do_GET()


def main():
    os.chdir(ROOT)
    # Au démarrage du service : si pas encore fait aujourd'hui, lancer le warmup
    maybe_start_warmup(force=False)
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    print("=" * 60)
    print("  ARD Kaolack — Dashboard climatique")
    print(f"  http://127.0.0.1:{PORT}/")
    print(f"  Cache : {CACHE_DIR}")
    print("  Warmup auto : 1er accès (ou démarrage) de chaque jour")
    print("=" * 60)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nArrêt.")
        server.server_close()


if __name__ == "__main__":
    main()
