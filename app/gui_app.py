# -*- coding: utf-8 -*-
"""
Zderzeniownik — aplikacja okienkowa (desktop) do nauki metodą zderzeniową
z powtórkami rozłożonymi w czasie.

Uruchamianie: python gui.py  (z głównego katalogu projektu)
"""
from __future__ import annotations

import re
import tkinter.font as tkfont
from pathlib import Path

import ttkbootstrap as tb
from ttkbootstrap import ScrolledText
from ttkbootstrap.constants import BOTH, LEFT, RIGHT, TOP, X, Y, YES, W, E, DISABLED, NORMAL
from tkinter import messagebox

from matplotlib.figure import Figure
from matplotlib.backends.backend_tkagg import FigureCanvasTkAgg

from . import digit_shapes, mnemonics, srs, storage

BASE_DIR = Path(__file__).resolve().parent.parent
DB_PATH = BASE_DIR / "zderzenia.db"
DATA_PATH = BASE_DIR / "data" / "koncepty.json"

THEME = "tokyo-night-dark"

OCENA_KOLOR = {1: "danger", 2: "warning", 3: "info", 4: "success"}
OCENA_ETYKIETA = {1: "😵 Nie pamiętam", 2: "😬 Trudne", 3: "🙂 Dobrze", 4: "😎 Łatwo"}

# --------------------------------------------------------------- Typografia
#
# Badania czytelności ekranowej (m.in. w trybie ciemnym) wskazują na kilka
# powtarzających się wniosków, które tu stosujemy:
#  - font bezszeryfowy czyta się lepiej na ekranie i mniej męczy oczy niż
#    szeryfowy przy dłuższym czytaniu (Nielsen Norman Group i in.);
#  - w trybie ciemnym czysta biel (#FFFFFF) na czerni razi — miękka biel /
#    złamana biel (np. #c0caf5 w motywie Tokyo Night) jest wygodniejsza;
#  - dla dłuższego tekstu na ekranie zalecany rozmiar to ok. 14-16px
#    (odpowiednik ok. 11-13pt w Tk) — mniejszy tekst męczy oczy;
#  - liczy się głównie rozmiar, odstępy i kontrast, nie egzotyczny wybór
#    kroju — dlatego wybieramy pierwszy dostępny, dobrze przetestowany font
#    systemowy z listy, zamiast na sztywno wymuszać jeden konkretny.
_FONT_KANDYDACI = [
    "Segoe UI", "Inter", "Helvetica Neue", "Ubuntu", "Noto Sans",
    "DejaVu Sans", "Arial", "Helvetica",
]
_wykryta_czcionka = {"family": ""}


def _wykryj_czcionke() -> None:
    """Wybiera pierwszy dostępny, czytelny font bezszeryfowy z listy kandydatów.

    Wymaga istniejącego okna Tk (wywoływane z ZderzeniownikApp.__init__).
    """
    try:
        rodziny = set(tkfont.families())
    except Exception:
        return
    for kand in _FONT_KANDYDACI:
        if kand in rodziny:
            _wykryta_czcionka["family"] = kand
            return


def FS(spec: str) -> str:
    """Doklleja wykrytą rodzinę czcionki do specyfikacji Tk w stylu '-size N -weight bold'."""
    fam = _wykryta_czcionka["family"]
    if not fam:
        return spec
    return f'-family "{fam}" {spec}'


def rozdzial_klucz(rozdzial: str) -> int:
    """Sortuje '10. X' po '2. Y' zamiast leksykograficznie."""
    m = re.match(r"(\d+)\.", rozdzial)
    return int(m.group(1)) if m else 999


def wstaw_z_pogrubieniem(text_widget, tekst: str) -> None:
    """Wstawia do ScrolledText tekst z prostym znacznikiem [b]...[/b] jako pogrubienie."""
    text_widget.configure(state=NORMAL)
    text_widget.delete("1.0", "end")
    text_widget.tag_configure("bold", font=FS("-weight bold -size 11"))
    parts = re.split(r"(\[b\].*?\[/b\])", tekst)
    for part in parts:
        m = re.match(r"\[b\](.*?)\[/b\]", part, re.S)
        if m:
            text_widget.insert("end", m.group(1), "bold")
        else:
            text_widget.insert("end", part)
    text_widget.configure(state=DISABLED)


class ZderzeniownikApp(tb.Window):
    def __init__(self):
        super().__init__(themename=THEME, title="💥 Zderzeniownik", size=(1220, 780))
        self.minsize(1080, 680)
        _wykryj_czcionke()

        self.conn = storage.connect(DB_PATH)
        dodane, zaktualizowane, _ = storage.seed_from_json(self.conn, DATA_PATH)
        if dodane or zaktualizowane:
            print(f"Bank pojęć: dodano {dodane} nowych, zaktualizowano treść {zaktualizowane} "
                  f"istniejących (bez ruszania Twojego postępu).")

        self.protocol("WM_DELETE_WINDOW", self._zamknij)

        self._build_shell()

        self.pages = {
            "dashboard": DashboardPage(self.content, self),
            "sesja": SesjaPage(self.content, self),
            "dodaj": DodajPage(self.content, self),
            "metoda": MetodaPage(self.content, self),
        }
        for page in self.pages.values():
            page.place(relx=0, rely=0, relwidth=1, relheight=1)

        self.show_page("dashboard")

    def _build_shell(self):
        sidebar = tb.Frame(self, bootstyle="dark", width=260)
        sidebar.pack(side=LEFT, fill=Y)
        sidebar.pack_propagate(False)

        tb.Label(
            sidebar, text="💥 Zderzeniownik", font=FS("-size 15 -weight bold"),
            bootstyle="inverse-dark", padding=(14, 24, 14, 8), wraplength=232,
        ).pack(fill=X)
        tb.Label(
            sidebar, text="egzamin inżynierski", font=FS("-size 10"),
            bootstyle="inverse-dark", padding=(14, 0, 14, 20),
        ).pack(fill=X)

        nav = [
            ("dashboard", "📊  Dashboard"),
            ("sesja", "💥  Sesja nauki"),
            ("dodaj", "➕  Dodaj pojęcie"),
            ("metoda", "📖  Metoda i liczby"),
        ]
        self._nav_buttons = {}
        for key, label in nav:
            btn = tb.Button(
                sidebar, text=label, bootstyle="dark",
                command=lambda k=key: self.show_page(k),
            )
            btn.pack(fill=X, padx=12, pady=4)
            self._nav_buttons[key] = btn

        tb.Label(
            sidebar, text="Dane zapisują się\nlokalnie w zderzenia.db",
            bootstyle="inverse-dark", font=FS("-size 9"), justify=LEFT,
            padding=(16, 20, 16, 16),
        ).pack(side="bottom", fill=X)

        self.content = tb.Frame(self)
        self.content.pack(side=LEFT, fill=BOTH, expand=YES)

    def show_page(self, name: str):
        for key, btn in self._nav_buttons.items():
            btn.configure(bootstyle="secondary" if key == name else "dark")
        page = self.pages[name]
        page.refresh()
        page.lift()

    def _zamknij(self):
        self.conn.close()
        self.destroy()


# ---------------------------------------------------------------- Dashboard

class DashboardPage(tb.Frame):
    def __init__(self, parent, app: ZderzeniownikApp):
        super().__init__(parent, padding=24)
        self.app = app

        tb.Label(self, text="Dashboard", font=FS("-size 20 -weight bold")).pack(anchor=W, pady=(0, 4))
        tb.Label(
            self, text="Duże liczby zapamiętuje się łatwiej niż tabelki — patrz i wracaj tu codziennie.",
            bootstyle="secondary",
        ).pack(anchor=W, pady=(0, 16))

        meters_frame = tb.Frame(self)
        meters_frame.pack(fill=X, pady=(0, 20))

        self.meter_streak = self._meter(meters_frame, "danger", "dni z rzędu 🔥")
        self.meter_due = self._meter(meters_frame, "warning", "do powtórki dziś")
        self.meter_mastered = self._meter(meters_frame, "success", "opanowane")
        self.meter_new = self._meter(meters_frame, "info", "jeszcze nietknięte")

        chart_card = tb.Labelframe(self, text="Postęp według rozdziałów", padding=12)
        chart_card.pack(fill=BOTH, expand=YES)

        BG = "#1a1b26"
        self.fig = Figure(figsize=(8, 5), dpi=100, facecolor=BG)
        self.ax = self.fig.add_subplot(111, facecolor=BG)
        self.canvas = FigureCanvasTkAgg(self.fig, master=chart_card)
        self.canvas.get_tk_widget().configure(bg=BG, highlightthickness=0)
        self.canvas.get_tk_widget().pack(fill=BOTH, expand=YES)

        tb.Button(self, text="🔄 Odśwież", bootstyle="secondary-outline",
                  command=self.refresh).pack(anchor=E, pady=(12, 0))

    def _meter(self, parent, style, subtext):
        holder = tb.Frame(parent)
        holder.pack(side=LEFT, expand=YES, padx=10)
        meter = tb.Meter(
            holder, bootstyle=style, amount_used=0, amount_total=100,
            meter_size=170, subtext=subtext, subtext_font=FS("-size 10"),
            text_font=FS("-size 26 -weight bold"), stripe_thickness=0,
        )
        meter.pack()
        return meter

    def refresh(self):
        s = storage.statystyki(self.app.conn)

        streak_cap = max(7, s["streak"])
        self.meter_streak.configure(amounttotal=streak_cap, amountused=s["streak"])
        self.meter_due.configure(amounttotal=max(1, s["total"]), amountused=s["zalegle"])
        self.meter_mastered.configure(amounttotal=max(1, s["total"]), amountused=s["opanowane"])
        self.meter_new.configure(amounttotal=max(1, s["total"]), amountused=s["nowe"])

        rows = sorted(s["per_rozdzial"], key=lambda r: rozdzial_klucz(r["rozdzial"]), reverse=True)
        etykiety = [r["rozdzial"][:32] for r in rows]
        wartosci = [100 * r["opanowane"] / r["total"] if r["total"] else 0 for r in rows]

        self.ax.clear()
        self.ax.set_facecolor("#1a1b26")
        colors = [_kolor_dla_procentu(v) for v in wartosci]
        bars = self.ax.barh(etykiety, wartosci, color=colors)
        self.ax.set_xlim(0, 100)
        self.ax.set_xlabel("% opanowanych pojęć", color="#c0caf5")
        self.ax.tick_params(colors="#c0caf5", labelsize=8)
        for spine in self.ax.spines.values():
            spine.set_color("#565f89")
        for bar, val in zip(bars, wartosci):
            self.ax.text(min(val + 2, 96), bar.get_y() + bar.get_height() / 2,
                         f"{val:.0f}%", va="center", fontsize=8, color="#c0caf5")
        self.fig.tight_layout()
        self.canvas.draw()


def _kolor_dla_procentu(v: float) -> str:
    if v >= 75:
        return "#9ece6a"
    if v >= 40:
        return "#e0af68"
    if v > 0:
        return "#f7768e"
    return "#414868"


# -------------------------------------------------------------------- Sesja

class SesjaPage(tb.Frame):
    def __init__(self, parent, app: ZderzeniownikApp):
        super().__init__(parent, padding=24)
        self.app = app
        self.queue: list = []
        self.idx = 0
        self.revealed = False
        self.tryb = "test"  # "nauka" (pierwsza ekspozycja) albo "test" (odsłoń + ocena)
        self.licznik = {"powtorki": 0, "nowe": 0}

        tb.Label(self, text="Sesja nauki", font=FS("-size 20 -weight bold")).pack(anchor=W, pady=(0, 4))
        tb.Label(
            self, text="Nowe pojęcie widzisz pierwszy raz? Najpierw je poznajesz — dopiero "
                       "potem testujemy, czy zostało w pamięci.",
            bootstyle="secondary",
        ).pack(anchor=W, pady=(0, 14))

        szybki = tb.Frame(self)
        szybki.pack(fill=X, pady=(0, 10))
        tb.Label(szybki, text="Szybki start:").pack(side=LEFT, padx=(0, 8))
        for n in (3, 5, 10, 15):
            tb.Button(
                szybki, text=f"⚡ {n} dziś", bootstyle="warning-outline",
                command=lambda n=n: self.szybki_start(n),
            ).pack(side=LEFT, padx=4)

        controls = tb.Frame(self)
        controls.pack(fill=X, pady=(0, 16))

        row1 = tb.Frame(controls)
        row1.pack(fill=X, pady=(0, 8))
        tb.Label(row1, text="Rozdział:").pack(side=LEFT)
        self.rozdzial_var = tb.StringVar(value="Wszystkie")
        self.rozdzial_combo = tb.Combobox(row1, textvariable=self.rozdzial_var,
                                           state="readonly", width=42)
        self.rozdzial_combo.pack(side=LEFT, padx=(6, 0), fill=X, expand=YES)

        row2 = tb.Frame(controls)
        row2.pack(fill=X)
        tb.Label(row2, text="Limit powtórek:").pack(side=LEFT)
        self.limit_var = tb.IntVar(value=20)
        tb.Spinbox(row2, from_=0, to=200, textvariable=self.limit_var, width=5).pack(
            side=LEFT, padx=(6, 16))

        tb.Label(row2, text="Nowych:").pack(side=LEFT)
        self.nowe_var = tb.IntVar(value=8)
        tb.Spinbox(row2, from_=0, to=50, textvariable=self.nowe_var, width=5).pack(
            side=LEFT, padx=(6, 16))

        tb.Button(row2, text="▶ Rozpocznij sesję", bootstyle="success",
                  command=self.start_session).pack(side=LEFT)

        self.progress_label = tb.Label(self, text="", bootstyle="secondary")
        self.progress_label.pack(anchor=W)
        self.progress = tb.Progressbar(self, bootstyle="success-striped", maximum=1, value=0)
        self.progress.pack(fill=X, pady=(2, 16))

        self.card = tb.Labelframe(self, text="", padding=20)
        self.card.pack(fill=BOTH, expand=YES)

        self.tryb_label = tb.Label(self.card, text="", font=FS("-size 11 -weight bold"),
                                    bootstyle="warning")
        self.tryb_label.pack(anchor=W)

        self.rozdzial_label = tb.Label(self.card, text="", bootstyle="secondary")
        self.rozdzial_label.pack(anchor=W)
        self.temat_label = tb.Label(self.card, text="Rozpocznij sesję, aby zobaczyć kartę",
                                     font=FS("-size 22 -weight bold"), wraplength=680)
        self.temat_label.pack(anchor=W, pady=(4, 16))

        self.reveal_btn = tb.Button(self.card, text="👁 Odsłoń", bootstyle="info",
                                     command=self.reveal, state=DISABLED)
        self.reveal_btn.pack(anchor=W)

        self.dalej_btn = tb.Button(self.card, text="Rozumiem, przetestuj mnie →",
                                    bootstyle="warning", command=self.zakoncz_nauke)

        self.fakt_label = tb.Label(self.card, text="", font=FS("-size 14"), wraplength=680,
                                    bootstyle="light")
        self.fakt_label.pack(anchor=W, pady=(16, 8), fill=X)

        self.mnemonik_box = tb.Labelframe(self.card, text="💥 Zderzenie", padding=10)

        self.mnemonik_display = tb.Label(self.mnemonik_box, text="", font=FS("-size 13 -weight bold"),
                                          wraplength=650, bootstyle="warning")

        self.mnemonik_hint = tb.Label(
            self.mnemonik_box,
            text="Nie masz jeszcze zderzenia dla tego pojęcia — wpisz własne skojarzenie w polu "
                 "poniżej. Utknąłeś? Kliknij „Wylosuj iskrę” po impuls do wyobraźni.",
            wraplength=650, bootstyle="secondary", font=FS("-size 10"), justify=LEFT,
        )
        entry_btns = tb.Frame(self.mnemonik_box)
        tb.Button(entry_btns, text="🎲 Wylosuj iskrę", bootstyle="secondary-outline",
                  command=self.wylosuj_iskre).pack(side=LEFT)
        self._entry_btns = entry_btns

        self.iskra_label = tb.Label(self.mnemonik_box, text="", wraplength=650,
                                     bootstyle="info", font=FS("-size 10 -slant italic"),
                                     justify=LEFT)

        self.mnemonik_entry = ScrolledText(self.mnemonik_box, height=3, autohide=True)
        self.mnemonik_entry.text.configure(wrap="word")

        rating = tb.Frame(self.card)
        rating.pack(anchor=W, pady=(20, 0))
        self.rating_frame = rating
        self.rating_buttons = []
        for ocena in (1, 2, 3, 4):
            b = tb.Button(
                rating, text=OCENA_ETYKIETA[ocena], bootstyle=OCENA_KOLOR[ocena],
                width=16, state=DISABLED, command=lambda o=ocena: self.rate(o),
            )
            b.pack(side=LEFT, padx=6)
            self.rating_buttons.append(b)

        self.summary_label = tb.Label(self, text="", font=FS("-size 13"), bootstyle="success")
        self.summary_label.pack(anchor=W, pady=(12, 0))

    def refresh(self):
        rozdzialy = ["Wszystkie"] + sorted(storage.lista_rozdzialow(self.app.conn), key=rozdzial_klucz)
        self.rozdzial_combo.configure(values=rozdzialy)
        if self.rozdzial_var.get() not in rozdzialy:
            self.rozdzial_var.set("Wszystkie")

    def szybki_start(self, n: int):
        rozdzial = None if self.rozdzial_var.get() == "Wszystkie" else self.rozdzial_var.get()
        self._uruchom(storage.szybka_sesja(self.app.conn, rozdzial, n))

    def start_session(self):
        rozdzial = None if self.rozdzial_var.get() == "Wszystkie" else self.rozdzial_var.get()
        self._uruchom(storage.sesja_karty(
            self.app.conn, rozdzial, self.limit_var.get(), self.nowe_var.get()
        ))

    def _uruchom(self, karty):
        self.queue = list(karty)
        self.idx = 0
        self.licznik = {"powtorki": 0, "nowe": 0}
        self.summary_label.configure(text="")

        if not self.queue:
            self.card.configure(text="")
            self.tryb_label.configure(text="")
            self.rozdzial_label.configure(text="")
            self.temat_label.configure(text="🎉 Brak zaległych powtórek i nowych pojęć na teraz.")
            self.fakt_label.configure(text="Wróć jutro albo wybierz inny rozdział / limit.")
            self.mnemonik_box.pack_forget()
            self.dalej_btn.pack_forget()
            self.reveal_btn.pack(anchor=W, before=self.fakt_label)
            self.reveal_btn.configure(state=DISABLED)
            for b in self.rating_buttons:
                b.configure(state=DISABLED)
            self.progress.configure(value=0, maximum=1)
            self.progress_label.configure(text="")
            return

        self.progress.configure(maximum=len(self.queue))
        self.show_card()

    def show_card(self):
        karta = self.queue[self.idx]
        self.revealed = False

        nowa = karta["due_date"] is None
        self.tryb = "nauka" if nowa else "test"

        self.card.configure(text=f"Karta #{karta['id']}" + ("  · NOWE" if nowa else ""))
        self.rozdzial_label.configure(text=karta["rozdzial"])
        self.temat_label.configure(text=karta["temat"])
        self.mnemonik_box.pack_forget()
        self.iskra_label.configure(text="")

        for b in self.rating_buttons:
            b.configure(state=DISABLED)

        if self.tryb == "nauka":
            # PIERWSZA EKSPOZYCJA: pokazujemy fakt od razu, bez testowania pamięci.
            self.tryb_label.configure(text="🆕 Poznajesz to pierwszy raz — najpierw się zapoznaj:")
            self.fakt_label.configure(text=karta["fakt"])
            self.reveal_btn.pack_forget()
            self.dalej_btn.pack(anchor=W, before=self.fakt_label)
        else:
            self.tryb_label.configure(text="")
            self.fakt_label.configure(text="")
            self.dalej_btn.pack_forget()
            self.reveal_btn.pack(anchor=W, before=self.fakt_label)
            self.reveal_btn.configure(state=NORMAL)

        self.progress.configure(value=self.idx)
        self.progress_label.configure(
            text=f"Karta {self.idx + 1} z {len(self.queue)}   "
                 f"(powtórzone: {self.licznik['powtorki']}, nowe: {self.licznik['nowe']})"
        )

    def zakoncz_nauke(self):
        """Po zapoznaniu się z nowym pojęciem przechodzimy do normalnego testu (ta sama karta)."""
        self.tryb = "test"
        self.tryb_label.configure(text="")
        self.fakt_label.configure(text="")
        self.dalej_btn.pack_forget()
        self.reveal_btn.pack(anchor=W, before=self.fakt_label)
        self.reveal_btn.configure(state=NORMAL)

    def reveal(self):
        karta = self.queue[self.idx]
        self.fakt_label.configure(text=karta["fakt"])
        self.reveal_btn.configure(state=DISABLED)

        self.mnemonik_box.pack(fill=X, pady=(8, 0), before=self.rating_frame)
        for w in (self.mnemonik_display, self.mnemonik_hint, self.mnemonik_entry,
                  self.iskra_label, self._entry_btns):
            w.pack_forget()

        if karta["mnemonik"]:
            self.mnemonik_display.configure(text=karta["mnemonik"])
            self.mnemonik_display.pack(anchor=W)
        else:
            self.mnemonik_hint.pack(anchor=W, pady=(0, 8))
            self._entry_btns.pack(anchor=W, pady=(0, 6))
            self.iskra_label.pack(anchor=W, pady=(0, 8))
            self.mnemonik_entry.pack(fill=X)
            self.mnemonik_entry.text.delete("1.0", "end")

        for b in self.rating_buttons:
            b.configure(state=NORMAL)
        self.revealed = True

    def wylosuj_iskre(self):
        karta = self.queue[self.idx]
        i = mnemonics.losuj_iskre(karta["temat"], karta["fakt"])
        czysty = re.sub(r"\[/?b\]", "", i.tekst)
        self.iskra_label.configure(text="🎲 " + czysty)

    def rate(self, ocena: int):
        if not self.revealed:
            return
        karta = self.queue[self.idx]

        if not karta["mnemonik"]:
            tekst = self.mnemonik_entry.text.get("1.0", "end").strip()
            if tekst:
                storage.zapisz_mnemonik(self.app.conn, karta["id"], tekst)

        jest_nowa = karta["due_date"] is None
        self.licznik["nowe" if jest_nowa else "powtorki"] += 1
        storage.zapisz_powtorke(self.app.conn, karta["id"], ocena)

        self.idx += 1
        if self.idx >= len(self.queue):
            self.finish()
        else:
            self.show_card()

    def finish(self):
        self.progress.configure(value=len(self.queue))
        self.card.configure(text="Koniec sesji 🎉")
        self.tryb_label.configure(text="")
        self.rozdzial_label.configure(text="")
        self.temat_label.configure(text="Świetna robota!")
        self.fakt_label.configure(text="")
        self.mnemonik_box.pack_forget()
        self.dalej_btn.pack_forget()
        self.reveal_btn.pack(anchor=W, before=self.fakt_label)
        self.reveal_btn.configure(state=DISABLED)
        for b in self.rating_buttons:
            b.configure(state=DISABLED)
        self.summary_label.configure(
            text=f"Powtórzone: {self.licznik['powtorki']}   Nowe: {self.licznik['nowe']}   "
                 f"— wróć na Dashboard, żeby zobaczyć uaktualnioną passę."
        )


# -------------------------------------------------------------------- Dodaj

class DodajPage(tb.Frame):
    def __init__(self, parent, app: ZderzeniownikApp):
        super().__init__(parent, padding=24)
        self.app = app

        tb.Label(self, text="Dodaj własne pojęcie", font=FS("-size 20 -weight bold")).pack(
            anchor=W, pady=(0, 4))
        tb.Label(self, text="Np. coś z wykładu, czego nie ma jeszcze w banku pojęć.",
                  bootstyle="secondary").pack(anchor=W, pady=(0, 20))

        form = tb.Frame(self)
        form.pack(fill=X)

        tb.Label(form, text="Rozdział").grid(row=0, column=0, sticky=W, pady=6)
        self.rozdzial_var = tb.StringVar()
        self.rozdzial_combo = tb.Combobox(form, textvariable=self.rozdzial_var, width=50)
        self.rozdzial_combo.grid(row=0, column=1, sticky=W, pady=6)

        tb.Label(form, text="Temat / pojęcie").grid(row=1, column=0, sticky=W, pady=6)
        self.temat_entry = tb.Entry(form, width=53)
        self.temat_entry.grid(row=1, column=1, sticky=W, pady=6)

        tb.Label(form, text="Kluczowy fakt").grid(row=2, column=0, sticky="nw", pady=6)
        self.fakt_text = ScrolledText(form, height=3, width=53, autohide=True)
        self.fakt_text.text.configure(wrap="word")
        self.fakt_text.grid(row=2, column=1, sticky=W, pady=6)

        tb.Label(form, text="Zderzenie (opcjonalnie)").grid(row=3, column=0, sticky="nw", pady=6)
        self.mnemonik_text = ScrolledText(form, height=3, width=53, autohide=True)
        self.mnemonik_text.text.configure(wrap="word")
        self.mnemonik_text.grid(row=3, column=1, sticky=W, pady=6)

        tb.Button(self, text="💾 Zapisz pojęcie", bootstyle="success",
                  command=self.zapisz).pack(anchor=W, pady=(20, 0))

        self.status_label = tb.Label(self, text="", bootstyle="success", font=FS("-size 11"))
        self.status_label.pack(anchor=W, pady=(10, 0))

    def refresh(self):
        rozdzialy = sorted(storage.lista_rozdzialow(self.app.conn), key=rozdzial_klucz)
        self.rozdzial_combo.configure(values=rozdzialy)

    def zapisz(self):
        rozdzial = self.rozdzial_var.get().strip()
        temat = self.temat_entry.get().strip()
        fakt = self.fakt_text.text.get("1.0", "end").strip()
        mnemonik = self.mnemonik_text.text.get("1.0", "end").strip() or None

        if not (rozdzial and temat and fakt):
            messagebox.showwarning("Brakuje danych", "Uzupełnij rozdział, temat i fakt.")
            return

        try:
            concept_id = storage.dodaj_koncept(self.app.conn, rozdzial, temat, fakt, mnemonik)
        except Exception as e:  # np. duplikat rozdzial+temat
            messagebox.showerror("Nie udało się zapisać", str(e))
            return

        self.status_label.configure(text=f"✅ Dodano pojęcie #{concept_id}: {temat}")
        self.temat_entry.delete(0, "end")
        self.fakt_text.text.delete("1.0", "end")
        self.mnemonik_text.text.delete("1.0", "end")
        self.refresh()


# ------------------------------------------------------------------- Metoda

class MetodaPage(tb.Frame):
    def __init__(self, parent, app: ZderzeniownikApp):
        super().__init__(parent, padding=24)
        self.app = app

        tb.Label(self, text="Metoda zderzeniowa i liczby", font=FS("-size 20 -weight bold")).pack(
            anchor=W, pady=(0, 12))

        body = tb.Frame(self)
        body.pack(fill=BOTH, expand=YES)
        body.columnconfigure(0, weight=1, uniform="col")
        body.columnconfigure(1, weight=1, uniform="col")
        body.rowconfigure(0, weight=1)

        left = tb.Labelframe(body, text="Jak działa metoda", padding=14)
        left.grid(row=0, column=0, sticky="nsew", padx=(0, 12))
        self.opis = ScrolledText(left, autohide=True, width=1)
        self.opis.text.configure(wrap="word")
        self.opis.pack(fill=BOTH, expand=YES)
        wstaw_z_pogrubieniem(self.opis.text, mnemonics.TEKST_METODY)
        self.opis.text.configure(state=DISABLED)

        right = tb.Labelframe(body, text="System kształtów cyfr (do dużych liczb)", padding=14)
        right.grid(row=0, column=1, sticky="nsew")

        grid = tb.Frame(right)
        grid.pack(fill=X, pady=(0, 16))
        for i, (cyfra, ksztalt) in enumerate(digit_shapes.KSZTALTY.items()):
            r, c = divmod(i, 2)
            frame = tb.Frame(grid)
            frame.grid(row=r, column=c, sticky=W, padx=6, pady=4)
            tb.Label(frame, text=cyfra, font=FS("-size 16 -weight bold"),
                      bootstyle="warning", width=2).pack(side=LEFT)
            tb.Label(frame, text=ksztalt, font=FS("-size 10")).pack(side=LEFT, padx=(6, 0))

        tb.Label(right, text="Wpisz liczbę z materiału (np. 24, 153, 65535):").pack(
            anchor=W, pady=(8, 4))
        row = tb.Frame(right)
        row.pack(anchor=W, fill=X)
        self.liczba_entry = tb.Entry(row, width=20)
        self.liczba_entry.pack(side=LEFT)
        tb.Button(row, text="Pokaż kształty", bootstyle="info-outline",
                  command=self.pokaz_ksztalty).pack(side=LEFT, padx=(8, 0))

        self.wynik_label = tb.Label(right, text="", wraplength=380, font=FS("-size 13 -weight bold"),
                                     bootstyle="warning")
        self.wynik_label.pack(anchor=W, pady=(12, 0))

    def refresh(self):
        pass

    def pokaz_ksztalty(self):
        liczba = self.liczba_entry.get().strip()
        wynik = digit_shapes.zamien_na_ksztalty(liczba)
        if not wynik.cyfry:
            self.wynik_label.configure(text="Wpisz jakąś liczbę.")
            return
        linie = " + ".join(f"{c}={k}" for c, k in zip(wynik.cyfry, wynik.ksztalty))
        self.wynik_label.configure(text=linie + "\n\nPołącz te obrazy zderzeniem — tak jak zwykłe pojęcia.")


def main():
    app = ZderzeniownikApp()
    app.mainloop()


if __name__ == "__main__":
    main()
