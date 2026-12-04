# -*- coding: utf-8 -*-
"""
System kształtów cyfr — klasyczna, ogólnie znana technika pamięciowa do
zapamiętywania liczb. Każdej cyfrze 0-9 przypisany jest stały, konkretny
kształt/obraz (bo cyfry same w sobie są abstrakcyjne i trudne do
zapamiętania, a obrazy — nie). Żeby zapamiętać liczbę, zamieniasz kolejne
cyfry na obrazy i łączysz je w scenkę tą samą metodą zderzeniową, co inne
pojęcia w tej aplikacji.

W Twoim materiale liczby pojawiają się non stop: 8 bitów = 1 bajt,
7 warstw OSI, 5 zasad SOLID, 24-bitowa głębia koloru = 16,7 mln kolorów,
3-way handshake TCP, itd. — to naturalne miejsce, żeby tej techniki użyć.
"""
from dataclasses import dataclass

KSZTALTY = {
    "0": "jajko / kółko",
    "1": "świeca / ołówek",
    "2": "łabędź",
    "3": "uszy myszki / okulary",
    "4": "krzesło / żaglówka",
    "5": "hak",
    "6": "wężyk / wisiorek",
    "7": "kosa / flaga na maszcie",
    "8": "bałwan / klepsydra",
    "9": "balon na sznurku",
}


@dataclass
class LancuchKsztaltow:
    liczba: str
    cyfry: list[str]
    ksztalty: list[str]


def zamien_na_ksztalty(liczba: str) -> LancuchKsztaltow:
    """Zamienia ciąg cyfr na listę skojarzonych z nimi kształtów."""
    cyfry = [c for c in liczba if c.isdigit()]
    ksztalty = [KSZTALTY.get(c, "?") for c in cyfry]
    return LancuchKsztaltow(liczba=liczba, cyfry=cyfry, ksztalty=ksztalty)
