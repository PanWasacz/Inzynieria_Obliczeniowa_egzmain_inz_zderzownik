# -*- coding: utf-8 -*-
"""
Interfejs webowy Zderzeniownika — ta sama baza danych co GUI/CLI.
Uruchamianie: python main.py web
"""
from __future__ import annotations
import re
import threading
import webbrowser
from pathlib import Path

from flask import (
    Flask, render_template, request, redirect,
    url_for, session as fs, jsonify,
)

from . import digit_shapes, mnemonics, storage
from .acronyms import SKROTY

BASE_DIR = Path(__file__).resolve().parent.parent
DB_PATH = BASE_DIR / "zderzenia.db"
DATA_PATH = BASE_DIR / "data" / "koncepty.json"

web_app = Flask(__name__, template_folder=str(BASE_DIR / "templates"))
web_app.secret_key = "zderzeniownik-web-4x7z"


def _conn():
    return storage.connect(DB_PATH)


def seed_db() -> None:
    conn = _conn()
    storage.seed_from_json(conn, DATA_PATH)
    conn.close()


def _rozdzial_klucz(r: str) -> int:
    m = re.match(r"(\d+)\.", r)
    return int(m.group(1)) if m else 999


def _acronyms_in(text: str) -> dict:
    return {k: v for k, v in SKROTY.items() if k in (text or "")}


# ──────────────────────────────────────────────── dashboard

@web_app.route("/")
def dashboard():
    conn = _conn()
    s = storage.statystyki(conn)
    conn.close()
    return render_template("dashboard.html", stats=s)


# ──────────────────────────────────────────────── sesja

@web_app.route("/sesja")
def sesja():
    conn = _conn()
    rozdzialy = sorted(storage.lista_rozdzialow(conn), key=_rozdzial_klucz)
    conn.close()
    return render_template("sesja.html", rozdzialy=rozdzialy)


@web_app.route("/sesja/start", methods=["POST"])
def sesja_start():
    rozdzial = request.form.get("rozdzial") or None
    if rozdzial == "Wszystkie":
        rozdzial = None

    tryb = request.form.get("tryb", "sesja")
    conn = _conn()
    if tryb == "szybka":
        n = int(request.form.get("n", 5))
        karty = storage.szybka_sesja(conn, rozdzial, n)
    else:
        limit = int(request.form.get("limit", 20))
        nowe = int(request.form.get("nowe", 8))
        karty = storage.sesja_karty(conn, rozdzial, limit, nowe)
    conn.close()

    ids = [dict(k)["id"] for k in karty]
    fs["q_ids"] = ids
    fs["q_idx"] = 0
    fs["q_phase"] = None
    fs["q_ct_pow"] = 0
    fs["q_ct_new"] = 0
    fs.modified = True
    if not ids:
        return redirect(url_for("sesja_koniec"))
    return redirect(url_for("sesja_karta"))


@web_app.route("/sesja/karta")
def sesja_karta():
    ids = fs.get("q_ids", [])
    idx = fs.get("q_idx", 0)
    if not ids or idx >= len(ids):
        return redirect(url_for("sesja_koniec"))

    conn = _conn()
    karta = storage.pobierz_koncept(conn, ids[idx])
    conn.close()
    d = dict(karta)

    jest_nowa = d["due_date"] is None
    phase = fs.get("q_phase")
    if phase is None:
        phase = "nauka" if jest_nowa else "test"
        fs["q_phase"] = phase
        fs.modified = True

    acronyms = _acronyms_in(d["temat"])
    acronyms.update(_acronyms_in(d["fakt"] or ""))

    return render_template(
        "sesja_karta.html",
        karta=d,
        jest_nowa=jest_nowa,
        phase=phase,
        idx=idx,
        total=len(ids),
        ct_pow=fs.get("q_ct_pow", 0),
        ct_new=fs.get("q_ct_new", 0),
        acronyms=acronyms,
    )


@web_app.route("/sesja/tryb_test", methods=["POST"])
def sesja_tryb_test():
    fs["q_phase"] = "test"
    fs.modified = True
    return redirect(url_for("sesja_karta"))


@web_app.route("/sesja/odkryj", methods=["POST"])
def sesja_odkryj():
    fs["q_phase"] = "reveal"
    fs.modified = True
    return redirect(url_for("sesja_karta"))


@web_app.route("/sesja/ocena", methods=["POST"])
def sesja_ocena():
    ocena = int(request.form.get("ocena", 3))
    mnemonik_tekst = request.form.get("mnemonik", "").strip()

    ids = fs.get("q_ids", [])
    idx = fs.get("q_idx", 0)
    if not ids or idx >= len(ids):
        return redirect(url_for("sesja_koniec"))

    conn = _conn()
    karta = storage.pobierz_koncept(conn, ids[idx])
    d = dict(karta)

    if mnemonik_tekst and not d["mnemonik"]:
        storage.zapisz_mnemonik(conn, ids[idx], mnemonik_tekst)

    storage.zapisz_powtorke(conn, ids[idx], ocena)
    conn.close()

    if d["due_date"] is None:
        fs["q_ct_new"] = fs.get("q_ct_new", 0) + 1
    else:
        fs["q_ct_pow"] = fs.get("q_ct_pow", 0) + 1

    fs["q_idx"] = idx + 1
    fs["q_phase"] = None
    fs.modified = True

    if idx + 1 >= len(ids):
        return redirect(url_for("sesja_koniec"))
    return redirect(url_for("sesja_karta"))


@web_app.route("/sesja/koniec")
def sesja_koniec():
    ct_pow = fs.pop("q_ct_pow", 0)
    ct_new = fs.pop("q_ct_new", 0)
    for k in ("q_ids", "q_idx", "q_phase"):
        fs.pop(k, None)
    return render_template("sesja_koniec.html", ct_pow=ct_pow, ct_new=ct_new)


# ──────────────────────────────────────────────── dodaj

@web_app.route("/dodaj", methods=["GET", "POST"])
def dodaj():
    conn = _conn()
    rozdzialy = sorted(storage.lista_rozdzialow(conn), key=_rozdzial_klucz)

    error = success = None
    if request.method == "POST":
        rozdzial = request.form.get("rozdzial", "").strip()
        temat = request.form.get("temat", "").strip()
        fakt = request.form.get("fakt", "").strip()
        mnemonik_v = request.form.get("mnemonik", "").strip() or None

        if not (rozdzial and temat and fakt):
            error = "Uzupełnij rozdział, temat i fakt."
        else:
            try:
                cid = storage.dodaj_koncept(conn, rozdzial, temat, fakt, mnemonik_v)
                rozdzialy = sorted(storage.lista_rozdzialow(conn), key=_rozdzial_klucz)
                success = f"Dodano pojęcie #{cid}: {temat}"
            except Exception as e:
                error = str(e)

    conn.close()
    return render_template("dodaj.html", rozdzialy=rozdzialy, error=error, success=success)


# ──────────────────────────────────────────────── metoda

@web_app.route("/metoda", methods=["GET", "POST"])
def metoda():
    wynik = None
    liczba = ""
    if request.method == "POST":
        liczba = request.form.get("liczba", "").strip()
        w = digit_shapes.zamien_na_ksztalty(liczba)
        if w.cyfry:
            wynik = list(zip(w.cyfry, w.ksztalty))

    return render_template(
        "metoda.html",
        tekst_metody=mnemonics.TEKST_METODY,
        ksztalty=digit_shapes.KSZTALTY,
        wynik=wynik,
        liczba=liczba,
    )


# ──────────────────────────────────────────────── skróty

@web_app.route("/skroty")
def skroty():
    q = request.args.get("q", "").strip().upper()
    if q:
        filtered = {
            k: v for k, v in SKROTY.items()
            if q in k or q in v.get("ang", "").upper() or q in v.get("pol", "").upper()
        }
    else:
        filtered = SKROTY
    return render_template("skroty.html", skroty=filtered, query=q,
                           total=len(SKROTY))


@web_app.route("/skroty/<skrot>")
def skrot_detail(skrot: str):
    info = SKROTY.get(skrot.upper())
    if info is None:
        return redirect(url_for("skroty"))
    return render_template("skrot_detail.html", skrot=skrot.upper(), info=info)


# ──────────────────────────────────────────────── iskra (AJAX)

@web_app.route("/iskra/<int:concept_id>")
def iskra(concept_id: int):
    conn = _conn()
    karta = storage.pobierz_koncept(conn, concept_id)
    conn.close()
    if karta is None:
        return jsonify({"error": "not found"}), 404
    d = dict(karta)
    i = mnemonics.losuj_iskre(d["temat"], d["fakt"])
    czysty = re.sub(r"\[/?b\]", "", i.tekst)
    return jsonify({"iskra": czysty})


# ──────────────────────────────────────────────── uruchom

def uruchom(port: int = 5000, otworz_przegladarke: bool = True) -> None:
    seed_db()
    if otworz_przegladarke:
        threading.Timer(1.2, lambda: webbrowser.open(f"http://localhost:{port}")).start()
    web_app.run(host="127.0.0.1", port=port, debug=False, use_reloader=False)
