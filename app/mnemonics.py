# -*- coding: utf-8 -*-
"""
Wsparcie dla metody zderzeniowej (metody łączenia dwóch obrazów / "link method").

WAŻNE: to narzędzie NIE tworzy za Ciebie gotowych skojarzeń. Techniki
pamięciowe (m.in. te promowane przez polskich trenerów pamięci, jak
Piotr Kotarski, oraz klasyczna "link method" opisywana w literaturze o
mnemotechnikach) działają dlatego, że obraz jest TWOIM własnym, osobistym,
absurdalnym wytworem — im bardziej prywatny, tym lepiej się klei.

Z literatury o metodzie łączenia (link method) wynika jedna kluczowa zasada,
którą wcześniejsza wersja tego generatora łamała: obrazy trzeba budować
wokół KRÓTKICH, ŁATWYCH DO WYOBRAŻENIA SŁÓW-KLUCZY, a nie całych zdań
technicznych. Dlatego "iskra" nie wrzuca już całego faktu do jednego zdania
— zamiast tego:
  1. Daje pojęciu (tematowi) konkretną, wyobrażalną POSTAĆ/OBIEKT.
  2. Każe tej postaci wykonać przesadną, absurdalną AKCJĘ w konkretnym MIEJSCU.
  3. Osobno przypomina krótki fragment faktu, który Twoja scena ma "krzyczeć".

Reszta (i tak najważniejsza) — czyli faktyczne sklejenie tych dwóch rzeczy
w jeden trwały obraz — należy do Ciebie.

Zasady dobrego "zderzenia", wspólne dla większości szkół pamięciowych:
  1. RUCH  - obrazy coś ze sobą robią, nie stoją bezczynnie
  2. PRZESADA - gigantyczne / mikroskopijne / w niemożliwej liczbie
  3. ZMYSŁY - dźwięk, zapach, temperatura, faktura
  4. ABSURD - im dziwniejsze, tym trwalsze
  5. TY W ŚRODKU - jeśli wstawisz siebie w scenę, zapamiętasz mocniej
  6. KRÓTKIE SŁOWA-KLUCZE - obraz buduj wokół 1-3 słów, nie całego zdania
"""
import random
import re
from dataclasses import dataclass

POSTACIE = [
    "neonowy robot", "gigantyczny krab", "świecąca meduza", "rozwścieczony flaming",
    "malutki smok", "chodząca kanapka", "ośmiornica w garniturze", "wampir na deskorolce",
    "duch w za dużym płaszczu", "kot-ninja", "gadający kaktus", "elektryczny jeż",
    "brodaty pingwin", "robot-kelner", "świecący dinozaur", "chmura z oczami",
]

CZASOWNIKI = [
    "robi absurdalny piruet", "nagle eksploduje konfetti", "zaczyna tańczyć jak szalona",
    "rozpływa się w kałużę", "rośnie do rozmiarów budynku", "kurczy się do rozmiaru pchły",
    "zaczyna świecić na zielono", "wydaje przeraźliwy pisk", "robi salto do tyłu",
    "zamienia się w chmurę dymu", "zaczyna się trząść jak galareta", "wystrzeliwuje w powietrze",
    "zapada się pod ziemię", "zaczyna płakać confetti zamiast łez", "obraca się jak bąk",
    "nagle zamarza w bezruchu", "eksploduje brokatem", "zaczyna żonglować własnymi rękami",
]

WZMACNIACZE = [
    "neonowy", "gigantyczny, wielkości bloku", "malutki jak ziarnko grochu",
    "cuchnący", "lepki od miodu", "oślepiająco błyszczący",
    "skrzypiący jak stare drzwi", "dymiący", "lodowaty",
    "gumowy i odbijający się", "metaliczny", "fosforyzujący na zielono",
]

MIEJSCA = [
    "na środku Rynku Głównego w Krakowie", "w Twojej kuchni",
    "na dachu budynku AGH", "we wnętrzu procesora, między tranzystorami",
    "na scenie podczas koncertu", "w akwarium pełnym ryb",
    "na torze wyścigowym F1", "w nieważkości, w kosmosie",
    "w Twoim plecaku", "na środku boiska podczas meczu",
    "w windzie, która utknęła", "na patelni na Twojej kuchence",
]

DZWIEKI = [
    "z ogłuszającym hukiem", "z piskiem opon", "z brzękiem tłuczonego szkła",
    "w kompletnej ciszy - co jest jeszcze bardziej niepokojące",
    "z basowym dudnieniem, które czujesz w klatce piersiowej",
    "z chichotem, który nie powinien tam wybrzmiewać",
]

# separatory, po których obcinamy fakt, żeby dostać krótkie, wyobrażalne hasło
_SEPARATORY = re.compile(r"[;:—–]| - | UWAGA| \(")


def _skroc_haslo(fakt: str, limit: int = 42, min_dlugosc: int = 14) -> str:
    """Wyciąga krótki, wyobrażalny fragment faktu zamiast całego zdania.

    Zgodnie z zasadą metody łączenia: obraz buduje się wokół 1-3 słów-kluczy,
    nie wokół pełnego zdania technicznego. Jeśli separator trafi się bardzo
    wcześnie (np. dwukropek zaraz po pierwszym słowie) i uciąłby prawie cały
    sens, ignorujemy go i tniemy po prostu po limicie znaków.
    """
    czesc = _SEPARATORY.split(fakt, maxsplit=1)[0].strip()
    if len(czesc) < min_dlugosc:
        czesc = fakt.strip()
    if len(czesc) > limit:
        obciete = czesc[:limit].rsplit(" ", 1)[0]
        czesc = (obciete or czesc[:limit]) + "…"
    return czesc or fakt[:limit]


@dataclass
class Iskra:
    temat: str
    haslo: str
    tekst: str


def losuj_iskre(temat: str, fakt: str) -> Iskra:
    """Losuje 'iskrę' inspiracji: postać dla tematu + absurdalna akcja + krótkie hasło z faktu."""
    postac = random.choice(POSTACIE)
    czasownik = random.choice(CZASOWNIKI)
    wzmacniacz = random.choice(WZMACNIACZE)
    miejsce = random.choice(MIEJSCA)
    dzwiek = random.choice(DZWIEKI)
    haslo = _skroc_haslo(fakt)

    tekst = (
        f"🎭 Wciel [b]{temat}[/b] w postać: {postac}.\n"
        f"💥 Ta postać ({wzmacniacz}) {czasownik}, {miejsce}, {dzwiek} — "
        f"i w tej samej chwili krzyczy do Ciebie: „{haslo}”.\n"
        f"Dopisz WŁASNY, jeszcze dziwniejszy szczegół, który połączy to z całym faktem "
        f"— to on zostanie w pamięci, nie ta iskra."
    )
    return Iskra(temat=temat, haslo=haslo, tekst=tekst)


TEKST_METODY = """\
[b]Metoda zderzeniowa (link method)[/b]

To jedna z najstarszych technik pamięciowych: żeby zapamiętać dwie rzeczy
razem, zamieniasz je w JEDEN, absurdalny, ruchomy obraz, w którym oba
elementy dosłownie na siebie "wpadają". Im dziwniejszy, bardziej przesadzony
i bardziej wielozmysłowy obraz — tym mocniej się klei w pamięci. To
podejście stosuje wielu trenerów pamięci (w Polsce popularyzowane m.in.
przez Piotra Kotarskiego), a jego korzenie sięgają starożytnych technik
mnemonicznych (tzw. "metoda łączenia" / link method).

[b]Kluczowa zasada, o którą łatwo się potknąć:[/b] obraz buduje się wokół
KRÓTKICH, ŁATWYCH DO WYOBRAŻENIA SŁÓW-KLUCZY (1-3 słowa), a nie wokół
całego zdania definicji. "Algorytm Dijkstry + nieujemne wagi" da się
wyobrazić. Cały akapit o poprawności algorytmu — nie.

[b]Jak używać tego narzędzia:[/b]
1. Program pokazuje Ci [b]pojęcie[/b] (np. nazwę algorytmu) i [b]kluczowy fakt[/b],
   który musisz do niego przykleić na egzaminie.
2. Twoim zadaniem jest wymyślić WŁASNY obraz zderzenia pojęcia z kluczowym
   słowem z tego faktu — im bardziej osobisty i głupi, tym lepiej.
3. Jeśli utkniesz, komenda/przycisk `iskra` da Ci gotową postać dla pojęcia
   i podpowie krótkie hasło z faktu, wokół którego budować scenę. To NIE
   jest gotowe skojarzenie — to tylko zapałka, iskrę musisz rozdmuchać sam.
4. Program dba o resztę: rozkłada powtórki w czasie (algorytm SM-2, ten sam
   rodzaj co w Anki), więc wracasz do pojęcia dokładnie wtedy, gdy zaczyna
   Ci umykać z pamięci.

Powodzenia na obronie / egzaminie kierunkowym!
"""
