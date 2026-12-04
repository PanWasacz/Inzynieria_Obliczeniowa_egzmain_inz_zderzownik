# -*- coding: utf-8 -*-
"""
Słownik skrótów technicznych używanych w materiałach egzaminowych.
Dane leżą w data/skroty.json (wspólne dla CLI, GUI i strony WWW). Każdy wpis:
pełna nazwa angielska, polskie tłumaczenie, opis, przykład użycia i uwaga.
"""
import json
from pathlib import Path

with open(Path(__file__).resolve().parent.parent / "data" / "skroty.json", encoding="utf-8") as _f:
    SKROTY: dict[str, dict] = json.load(_f)
