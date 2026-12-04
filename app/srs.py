# -*- coding: utf-8 -*-
"""
Algorytm powtórek rozłożonych w czasie (SM-2, ten sam rodzaj co w Anki).

Cztery przyciski oceny, jak w Anki:
  1 = Nie pamiętam   -> wraca na jutro, reset passy
  2 = Trudne          -> mały przyrost interwału
  3 = Dobrze           -> normalny przyrost interwału
  4 = Łatwo            -> większy przyrost + premia do współczynnika łatwości

W środku mapujemy to na klasyczną skalę jakości SM-2 (0-5).
"""
from dataclasses import dataclass

OCENA_NA_JAKOSC = {1: 0, 2: 3, 3: 4, 4: 5}

OPISY_OCEN = {
    1: "Nie pamiętam",
    2: "Trudne",
    3: "Dobrze",
    4: "Łatwo",
}


@dataclass
class StanSRS:
    ease: float
    interval: int  # w dniach
    repetitions: int


def nastepny_stan(stan: StanSRS, ocena: int) -> StanSRS:
    """Zwraca nowy stan SRS na podstawie oceny użytkownika (1-4)."""
    jakosc = OCENA_NA_JAKOSC[ocena]

    ease = stan.ease
    interval = stan.interval
    repetitions = stan.repetitions

    if jakosc < 3:
        repetitions = 0
        interval = 1
    else:
        if repetitions == 0:
            interval = 1
        elif repetitions == 1:
            interval = 6
        else:
            interval = max(1, round(interval * ease))
        repetitions += 1

    ease = ease + (0.1 - (5 - jakosc) * (0.08 + (5 - jakosc) * 0.02))
    if ease < 1.3:
        ease = 1.3

    return StanSRS(ease=round(ease, 3), interval=interval, repetitions=repetitions)
