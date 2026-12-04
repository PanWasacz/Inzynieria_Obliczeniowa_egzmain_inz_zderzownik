# -*- coding: utf-8 -*-
"""Warstwa dostępu do lokalnej bazy SQLite (pojęcia + historia powtórek)."""
from __future__ import annotations

import json
import sqlite3
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Optional

from . import srs

SCHEMA = """
CREATE TABLE IF NOT EXISTS concepts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    rozdzial TEXT NOT NULL,
    temat TEXT NOT NULL,
    fakt TEXT NOT NULL,
    mnemonik TEXT,
    ease REAL NOT NULL DEFAULT 2.5,
    interval INTEGER NOT NULL DEFAULT 0,
    repetitions INTEGER NOT NULL DEFAULT 0,
    due_date TEXT,              -- ISO data; NULL = nigdy nie powtarzane (nowe)
    last_reviewed TEXT,
    UNIQUE(rozdzial, temat)
);

CREATE TABLE IF NOT EXISTS reviews_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    concept_id INTEGER NOT NULL,
    reviewed_at TEXT NOT NULL,   -- ISO datetime
    ocena INTEGER NOT NULL,
    FOREIGN KEY(concept_id) REFERENCES concepts(id)
);
"""


def connect(db_path: Path) -> sqlite3.Connection:
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    conn.executescript(SCHEMA)
    conn.commit()
    return conn


def seed_from_json(conn: sqlite3.Connection, json_path: Path) -> tuple[int, int, int]:
    """Wczytuje pojęcia z pliku JSON.

    Dla nowych (rozdzial, temat) dodaje wiersz. Dla już istniejących
    aktualizuje TYLKO treść faktu, jeśli się zmieniła w źródle (np. poprawka
    merytoryczna) — nigdy nie rusza postępu (ease/interval/repetitions/due_date)
    ani zapisanego przez Ciebie zderzenia.

    Zwraca (dodane, zaktualizowane_fakty, bez_zmian).
    """
    with open(json_path, encoding="utf-8") as f:
        items = json.load(f)

    dodane = 0
    zaktualizowane = 0
    bez_zmian = 0
    for item in items:
        row = conn.execute(
            "SELECT id, fakt FROM concepts WHERE rozdzial = ? AND temat = ?",
            (item["rozdzial"], item["temat"]),
        ).fetchone()
        if row:
            if row["fakt"] != item["fakt"]:
                conn.execute("UPDATE concepts SET fakt = ? WHERE id = ?", (item["fakt"], row["id"]))
                zaktualizowane += 1
            else:
                bez_zmian += 1
            continue
        conn.execute(
            "INSERT INTO concepts (rozdzial, temat, fakt) VALUES (?, ?, ?)",
            (item["rozdzial"], item["temat"], item["fakt"]),
        )
        dodane += 1
    conn.commit()
    return dodane, zaktualizowane, bez_zmian


def dodaj_koncept(conn: sqlite3.Connection, rozdzial: str, temat: str, fakt: str,
                   mnemonik: Optional[str] = None) -> int:
    cur = conn.execute(
        "INSERT INTO concepts (rozdzial, temat, fakt, mnemonik) VALUES (?, ?, ?, ?)",
        (rozdzial, temat, fakt, mnemonik),
    )
    conn.commit()
    return cur.lastrowid


def pobierz_koncept(conn: sqlite3.Connection, concept_id: int) -> Optional[sqlite3.Row]:
    return conn.execute("SELECT * FROM concepts WHERE id = ?", (concept_id,)).fetchone()


def lista_rozdzialow(conn: sqlite3.Connection) -> list[str]:
    rows = conn.execute("SELECT DISTINCT rozdzial FROM concepts ORDER BY rozdzial").fetchall()
    return [r["rozdzial"] for r in rows]


def sesja_karty(conn: sqlite3.Connection, rozdzial: Optional[str], limit_powtorek: int,
                 limit_nowych: int) -> list[sqlite3.Row]:
    """Zwraca karty na dzisiejszą sesję: najpierw zaległe powtórki, potem nowe (losowa kolejność)."""
    dzis = date.today().isoformat()
    where = "due_date IS NOT NULL AND due_date <= ?"
    params: list = [dzis]
    if rozdzial:
        where += " AND rozdzial = ?"
        params.append(rozdzial)
    powtorki = conn.execute(
        f"SELECT * FROM concepts WHERE {where} ORDER BY due_date ASC LIMIT ?",
        (*params, limit_powtorek),
    ).fetchall()

    where_n = "due_date IS NULL"
    params_n: list = []
    if rozdzial:
        where_n += " AND rozdzial = ?"
        params_n.append(rozdzial)
    nowe = conn.execute(
        f"SELECT * FROM concepts WHERE {where_n} ORDER BY RANDOM() LIMIT ?",
        (*params_n, limit_nowych),
    ).fetchall()

    return list(powtorki) + list(nowe)


def szybka_sesja(conn: sqlite3.Connection, rozdzial: Optional[str], n: int) -> list[sqlite3.Row]:
    """Sesja "chcę dziś przerobić N pojęć": najpierw do N zaległych powtórek,
    resztę limitu dopełnia losowymi nowymi pojęciami — łącznie maks. N kart."""
    dzis = date.today().isoformat()
    where = "due_date IS NOT NULL AND due_date <= ?"
    params: list = [dzis]
    if rozdzial:
        where += " AND rozdzial = ?"
        params.append(rozdzial)
    powtorki = conn.execute(
        f"SELECT * FROM concepts WHERE {where} ORDER BY due_date ASC LIMIT ?",
        (*params, n),
    ).fetchall()

    brakuje = n - len(powtorki)
    nowe: list = []
    if brakuje > 0:
        where_n = "due_date IS NULL"
        params_n: list = []
        if rozdzial:
            where_n += " AND rozdzial = ?"
            params_n.append(rozdzial)
        nowe = conn.execute(
            f"SELECT * FROM concepts WHERE {where_n} ORDER BY RANDOM() LIMIT ?",
            (*params_n, brakuje),
        ).fetchall()

    return list(powtorki) + list(nowe)


def zapisz_mnemonik(conn: sqlite3.Connection, concept_id: int, mnemonik: str) -> None:
    conn.execute("UPDATE concepts SET mnemonik = ? WHERE id = ?", (mnemonik, concept_id))
    conn.commit()


def zapisz_powtorke(conn: sqlite3.Connection, concept_id: int, ocena: int) -> srs.StanSRS:
    row = pobierz_koncept(conn, concept_id)
    stan = srs.StanSRS(ease=row["ease"], interval=row["interval"], repetitions=row["repetitions"])
    nowy_stan = srs.nastepny_stan(stan, ocena)

    teraz = datetime.now()
    nowa_due = (date.today() + timedelta(days=nowy_stan.interval)).isoformat()

    conn.execute(
        """UPDATE concepts
           SET ease = ?, interval = ?, repetitions = ?, due_date = ?, last_reviewed = ?
           WHERE id = ?""",
        (nowy_stan.ease, nowy_stan.interval, nowy_stan.repetitions, nowa_due,
         teraz.isoformat(timespec="seconds"), concept_id),
    )
    conn.execute(
        "INSERT INTO reviews_log (concept_id, reviewed_at, ocena) VALUES (?, ?, ?)",
        (concept_id, teraz.isoformat(timespec="seconds"), ocena),
    )
    conn.commit()
    return nowy_stan


def statystyki(conn: sqlite3.Connection) -> dict:
    total = conn.execute("SELECT COUNT(*) AS n FROM concepts").fetchone()["n"]
    nowe = conn.execute("SELECT COUNT(*) AS n FROM concepts WHERE due_date IS NULL").fetchone()["n"]
    dzis = date.today().isoformat()
    zalegle = conn.execute(
        "SELECT COUNT(*) AS n FROM concepts WHERE due_date IS NOT NULL AND due_date <= ?", (dzis,)
    ).fetchone()["n"]
    opanowane = conn.execute(
        "SELECT COUNT(*) AS n FROM concepts WHERE interval >= 21"
    ).fetchone()["n"]

    per_rozdzial = conn.execute(
        """SELECT rozdzial,
                  COUNT(*) AS total,
                  SUM(CASE WHEN interval >= 21 THEN 1 ELSE 0 END) AS opanowane,
                  SUM(CASE WHEN due_date IS NULL THEN 1 ELSE 0 END) AS nowe
           FROM concepts GROUP BY rozdzial ORDER BY rozdzial"""
    ).fetchall()

    dni_z_powtorkami = conn.execute(
        "SELECT DISTINCT substr(reviewed_at, 1, 10) AS dzien FROM reviews_log ORDER BY dzien DESC"
    ).fetchall()
    dni = [r["dzien"] for r in dni_z_powtorkami]

    streak = 0
    kursor = date.today()
    dni_set = set(dni)
    # jeśli dziś jeszcze nic nie powtórzono, streak liczymy od wczoraj wstecz,
    # żeby nie karać za to, że dzień się jeszcze nie skończył
    if kursor.isoformat() not in dni_set:
        kursor = kursor - timedelta(days=1)
    while kursor.isoformat() in dni_set:
        streak += 1
        kursor -= timedelta(days=1)

    return {
        "total": total,
        "nowe": nowe,
        "zalegle": zalegle,
        "opanowane": opanowane,
        "per_rozdzial": per_rozdzial,
        "streak": streak,
        "dni_nauki_lacznie": len(dni),
    }


def eksportuj_do_json(conn: sqlite3.Connection, sciezka: Path) -> int:
    rows = conn.execute("SELECT * FROM concepts ORDER BY rozdzial, id").fetchall()
    dane = [dict(r) for r in rows]
    with open(sciezka, "w", encoding="utf-8") as f:
        json.dump(dane, f, ensure_ascii=False, indent=2)
    return len(dane)
