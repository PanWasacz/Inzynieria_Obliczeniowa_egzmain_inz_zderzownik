# 💥 Zderzeniownik

**▶ Wersja online: https://inzynieria-obliczeniowa-egzmain-inz-zderzownik.malopolanie-zhr.workers.dev**
(działa w przeglądarce, bez instalacji; postęp zapisuje się w tej przeglądarce)

Aplikacja (okienkowa + terminalowa + strona WWW) do nauki na **egzamin inżynierski**
(Inżynieria Obliczeniowa, AGH) metodą zderzeniową połączoną z powtórkami
rozłożonymi w czasie (algorytm SM-2 — ten sam rodzaj co w Anki).

Zawiera gotowy bank **281 pojęć** (fakty sprawdzone z notatkami `baza_szczegolowo`) wyciągniętych z Twojego zestawu 17 tematów
egzaminacyjnych (algorytmy, architektura komputerów, systemy operacyjne,
OOP, bazy danych, projektowanie oprogramowania, sieci, metody numeryczne,
statystyka, przetwarzanie równoległe, optymalizacja, grafika, narzędzia
inżynierskie) — ze szczególnym naciskiem na te "haczyki" i korekty, które
w Twoich notatkach są wprost oznaczone jako częste błędy (np. że Bellman-Ford
działa dla grafów bez ujemnych *cykli*, a nie bez cykli w ogóle; że UDP jest
zawodny, a nie "nieniezawodny"; że O/Ω/Θ to granice wzrostu funkcji, a nie
synonimy best/average/worst case).

## Wersja w przeglądarce (strona)

Ta sama nauka działa jako strona statyczna: `index.html` + `strona/` + `data/`.
Nie potrzebuje serwera aplikacji, więc da się ją postawić za darmo na
Cloudflare Pages albo GitHub Pages (patrz „Publikacja strony” niżej).

- Postęp (oceny, zderzenia, własne pojęcia, passa dni) zapisuje się w
  `localStorage` **tej przeglądarki**. Inny komputer lub telefon to osobny
  postęp; przenosisz go zakładką **Kopia** (eksport/import JSON).
- Import przyjmuje też plik z `python main.py eksportuj kopia.json`, więc
  postęp z wersji okienkowej da się przenieść na stronę.
- Niczego się nie wybiera: pulpit pokazuje od razu jedno pojęcie, a po ocenie
  następne. Nowe pojęcie najpierw czytasz, po 3 kartach wraca jako test.
  „Nie pamiętam” wraca po 3 kartach, „Trudne” po 6, pierwsze „Dobrze” po 12,
  a w kolejne dni powtórki ustala SM-2 (zaległe mają pierwszeństwo przed nowymi).
- „Już to umiem” od razu zalicza pojęcie do opanowanych; wróci sprawdzić po 21 dniach.
- Pod faktem jest krótka teoria i przykład (pola `teoria` i `przyklad`, tylko na stronie).
  W `przyklad` wzory pisze się w LaTeX-u między znakami `$`, każdy krok w osobnej linii.
- Klawiatura: spacja odsłania fakt i przechodzi dalej, 1–4 to ocena, 5 to „Już to umiem”.

Lokalnie (przeglądarka nie wczyta danych z `file://`):

```bash
python -m http.server 8000      # w folderze projektu, potem http://localhost:8000
node testy/srs.test.mjs         # test: SM-2 w JS liczy to samo co app/srs.py + kolejka kart
```

Kroje pisma w `strona/fonty/` (Bricolage Grotesque, Onest) są na licencji OFL,
a KaTeX 0.19.1 w `strona/katex/` (wzory) na licencji MIT.

## Instalacja

```bash
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

## Uruchomienie — aplikacja okienkowa (zalecane)

```bash
python gui.py
```

Bank pojęć wczytuje się automatycznie przy pierwszym starcie (nic nie trzeba
importować ręcznie). Aplikacja ma cztery zakładki w panelu bocznym:

- **📊 Dashboard** — duże, kolorowe liczniki (passa dni nauki, zaległe na
  dziś, opanowane, jeszcze nietknięte) + wykres postępu wg rozdziału. Duże
  liczby i wykresy zapamiętuje się łatwiej niż suchą tabelkę, więc to
  pierwsza rzecz, którą widzisz po odpaleniu.
- **💥 Sesja nauki** — wybierz rozdział / limit kart i ucz się. Pojęcie, które
  widzisz pierwszy raz, najpierw pokazuje się razem z faktem do przeczytania
  (bez testowania pamięci) — dopiero gdy klikniesz „Rozumiem, przetestuj
  mnie”, przechodzisz do normalnego trybu: odsłoń fakt i (jeśli już masz)
  swoje zderzenie → oceń się 1-4. Jeśli zderzenia jeszcze nie ma, dopisujesz
  je od razu, z opcjonalnym przyciskiem „Wylosuj iskrę” jako impulsem do
  wyobraźni. Przyciski „Szybki start: 3 / 5 / 10 / 15 dziś” od razu
  odpalają sesję o tej wielkości bez ustawiania suwaków. Nowe pojęcia
  pojawiają się w losowej kolejności — nie zawsze te same na starcie.
- **➕ Dodaj pojęcie** — formularz do dopisania własnych pojęć spoza banku
  (np. z wykładu).
- **📖 Metoda i liczby** — wyjaśnienie metody zderzeniowej oraz **system
  kształtów cyfr** do zapamiętywania liczb (8 bitów = 1 bajt, 7 warstw OSI,
  24-bit = 16,7 mln kolorów…) — wpisujesz liczbę, dostajesz łańcuch obrazów
  do sklejenia zderzeniem.

## Uruchomienie — wersja terminalowa (opcjonalnie)

Jeśli wolisz szybką sesję bez okienek (np. przez SSH albo w wolnej chwili
w terminalu VS Code), cały ten sam bank pojęć i ta sama baza `zderzenia.db`
są też dostępne z linii poleceń:

```bash
python main.py importuj          # tylko za pierwszym razem
python main.py metoda
python main.py sesja
```

## Jak działa metoda zderzeniowa

```bash
python main.py metoda
```

Krótko: żeby zapamiętać parę (pojęcie ↔ kluczowy fakt), tworzysz w głowie
JEDEN absurdalny, przesadzony, wielozmysłowy obraz, w którym te dwie rzeczy
dosłownie na siebie "wpadają". Program pilnuje Cię, żebyś wracał do każdego
pojęcia dokładnie wtedy, gdy zaczyna Ci umykać z pamięci — resztę (czyli sam
obraz) wymyślasz Ty, bo to właśnie osobisty, autorski absurd najlepiej się
klei.

## Codzienna nauka (terminal)

```bash
python main.py sesja                    # domyślna sesja: zaległe + do 8 nowych
python main.py sesja --rozdzial "4. Algorytmy i struktury danych"
python main.py sesja --limit 30 --nowe 5
```

W trakcie sesji:
1. Widzisz temat → próbujesz przypomnieć sobie fakt i swoje zderzenie.
2. Enter odsłania fakt i (jeśli już istnieje) Twoje zapisane skojarzenie.
3. Jeśli zderzenia jeszcze nie ma — piszesz je od razu (opcjonalnie z
   podpowiedzią `iskra`, patrz niżej).
4. Oceniasz siebie: `1` Nie pamiętam / `2` Trudne / `3` Dobrze / `4` Łatwo.
   Na tej podstawie program wylicza, kiedy pokazać kartę znowu.

## Pozostałe komendy terminalowe

```bash
python main.py rozdzialy            # lista rozdziałów + ile pojęć/opanowanych
python main.py statystyki           # passa dni, zaległości, pasek postępu wg rozdziału
python main.py iskra 42             # losowa "iskra" inspiracji dla pojęcia o id 42
python main.py dodaj                # dodaj własne pojęcie (np. z wykładu, którego tu brakuje)
python main.py eksportuj kopia.json # zrzut całej bazy (pojęcia + zderzenia + postęp) do JSON
python main.py reset --tak          # czyści bazę od zera (nieodwracalne)
```

## Gdzie mieszkają dane

Wszystko trzyma się lokalnie w pliku `zderzenia.db` (SQLite) w katalogu
projektu — żadnej chmury, żadnego internetu. Skopiuj ten plik, jeśli
przenosisz się na inny komputer, albo rób regularnie `python main.py
eksportuj` jako kopię zapasową w czytelnym formacie JSON.

## Struktura projektu

```
zderzeniownik/
├── gui.py                   # punkt wejścia aplikacji okienkowej (zalecane)
├── main.py                  # punkt wejścia CLI (terminal, opcjonalnie)
├── requirements.txt
├── index.html               # strona statyczna (wersja w przeglądarce)
├── strona/                  # app.js, srs.js (SM-2 jak w app/srs.py), style.css
├── testy/srs.test.mjs       # zgodność SM-2: JS vs Python
├── data/koncepty.json       # bank 281 pojęć (rozdział, temat, fakt, teoria, przykład)
├── data/skroty.json         # słownik 32 skrótów (wspólny dla CLI i strony)
├── app/
│   ├── gui_app.py            # aplikacja okienkowa (ttkbootstrap + matplotlib)
│   ├── cli.py                 # komendy terminalowe: sesja, statystyki, dodaj...
│   ├── storage.py             # SQLite: pojęcia + log powtórek (wspólne dla GUI i CLI)
│   ├── srs.py                  # algorytm SM-2 (wspólny)
│   ├── mnemonics.py            # generator "iskier" do metody zderzeniowej (wspólny)
│   └── digit_shapes.py         # system kształtów cyfr do dużych liczb
└── zderzenia.db              # tworzy się automatycznie przy pierwszym starcie
```

Chcesz rozbudować bank pojęć o kolejne materiały (np. slajdy z wykładów)?
Dopisz wpisy w `data/koncepty.json` w formacie
`{"rozdzial": "...", "temat": "...", "fakt": "...", "teoria": "...", "przyklad": "..."}` i uruchom ponownie
`python main.py importuj` (albo po prostu odpal `python gui.py` — bank
wczytuje się automatycznie przy starcie). Nowe pojęcia zostaną dodane, a
jeśli zmienisz treść `fakt` dla pojęcia, które już masz w bazie, jego opis
zaktualizuje się automatycznie — bez ruszania Twojego postępu, zderzeń
ani dat powtórek.

Powodzenia na egzaminie! 🎓

## Publikacja strony (GitHub + Cloudflare Pages)

1. Utwórz puste repozytorium na GitHubie (bez README), a potem w folderze projektu:

   ```bash
   git add .
   git commit -m "Zderzeniownik: strona statyczna i poprawione pojęcia"
   git branch -M main
   git remote add origin https://github.com/<login>/zderzeniownik.git
   git push -u origin main
   ```

2. Cloudflare → **Workers & Pages** → **Create** → **Import a repository**,
   wybierz repozytorium. Ustawienia zostaw domyślne (Deploy command:
   `npx wrangler deploy`). Resztę robi `wrangler.jsonc`: kopiuje do `dist/`
   tylko `index.html`, `strona/` i `data/` i wysyła wyłącznie ten folder.
   Nazwa Workera w panelu musi się zgadzać z `name` w `wrangler.jsonc`.

3. Każdy `git push` na `main` sam aktualizuje stronę (`<nazwa>.<konto>.workers.dev`).

Nie używaj „Direct Upload” (przeciągnięcia folderu): wtedy na serwer trafiłby
też Twój `zderzenia.db` i `.venv`. Przez Gita idzie tylko to, czego nie
wyklucza `.gitignore`.

## Jeśli udostępniasz to jako publiczne repo

- `zderzenia.db` (Twój postęp) jest już w `.gitignore` — nie wpadnie do repo.
  Każdy, kto sklonuje projekt, startuje z czystą kartoteką i buduje własny
  postęp od zera.
- Bank pojęć (`data/koncepty.json`) jest wspólny — jeśli ktoś dorzuci własne
  pojęcia przez `dodaj` / formularz w GUI, trafiają tylko do jego lokalnej
  bazy, a nie do repo, chyba że sam je wyeksportuje i doda do JSON-a przez
  pull requesta.
- Licencja: MIT (plik `LICENSE`) — kolega może forkować, modyfikować,
  używać do własnego egzaminu bez pytania o zgodę.
