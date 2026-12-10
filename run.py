#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Lanceur unique — double-clic ou: python run.py"""
from __future__ import annotations
import os
import sys
import traceback
from pathlib import Path

ROOT = Path(__file__).resolve().parent
os.chdir(ROOT)
sys.path.insert(0, str(ROOT / "server"))

def main():
    print("=" * 60)
    print("  ARD Kaolack — Dashboard climatique")
    print("  Dossier :", ROOT)
    print("=" * 60)
    # checks
    need = [
        ROOT / "index.html",
        ROOT / "server" / "app.py",
        ROOT / "data" / "points.json",
        ROOT / "data" / "abcmap" / "catalogue.json",
    ]
    missing = [str(p) for p in need if not p.exists()]
    if missing:
        print("FICHIERS MANQUANTS :")
        for m in missing:
            print("  -", m)
        print("\nExtraire le ZIP en entier, puis relancer.")
        return 1

    try:
        import app as server_app  # noqa: server/app.py
    except SyntaxError as e:
        print("ERREUR DE SYNTAXE dans server/app.py :", e)
        traceback.print_exc()
        return 1
    except Exception as e:
        print("Impossible d'importer le serveur :", e)
        traceback.print_exc()
        return 1

    try:
        server_app.main()
    except OSError as e:
        if "Address already in use" in str(e) or getattr(e, "winerror", None) == 10048:
            print("\nLe port 8080 est déjà utilisé.")
            print("Fermez l'autre fenêtre du serveur, ou définissez PORT=8081")
            print("  set PORT=8081")
            print("  python run.py")
        else:
            print("Erreur réseau/port :", e)
            traceback.print_exc()
        return 1
    except KeyboardInterrupt:
        print("\nArrêt.")
        return 0
    except Exception as e:
        print("Erreur au démarrage :", e)
        traceback.print_exc()
        return 1
    return 0

if __name__ == "__main__":
    code = 1
    try:
        code = main() or 0
    except Exception:
        traceback.print_exc()
        code = 1
    if sys.platform.startswith("win") and code != 0:
        input("\nAppuyez sur Entrée pour fermer…")
    sys.exit(code)
