# -*- coding: utf-8 -*-
from __future__ import annotations

from pathlib import Path
from typing import Optional

import typer
from rich.console import Console
from rich.panel import Panel
from rich.progress import BarColumn, Progress, TextColumn
from rich.prompt import Confirm, IntPrompt, Prompt
from rich.table import Table

from . import mnemonics, srs, storage

BASE_DIR = Path(__file__).resolve().parent.parent
DB_PATH = BASE_DIR / "zderzenia.db"
DATA_PATH = BASE_DIR / "data" / "koncepty.json"

app = typer.Typer(
    help="💥 Zderzeniownik — nauka do egzaminu inżynierskiego metodą zderzeniową",
    add_completion=False,
)
console = Console()


def _conn():
    return storage.connect(DB_PATH)


@app.command()
def importuj():
    """Wczytuje / uzupełnia bank pojęć z data/koncepty.json do lokalnej bazy."""
    conn = _conn()
    dodane, zaktualizowane, bez_zmian = storage.seed_from_json(conn, DATA_PATH)
    console.print(
        f"[green]Dodano {dodane} nowych pojęć.[/green] "
        f"[yellow]Zaktualizowano treść {zaktualizowane} istniejących (bez ruszania postępu).[/yellow] "
        f"[dim]({bez_zmian} bez zmian)[/dim]"
    )
    conn.close()


@app.command()
def rozdzialy():
    """Pokazuje listę rozdziałów i liczbę pojęć w każdym."""
    conn = _conn()
    stats = storage.statystyki(conn)
    table = Table(title="Rozdziały egzaminu")
    table.add_column("Rozdział", style="cyan")
    table.add_column("Pojęć", justify="right")
    table.add_column("Opanowane", justify="right", style="green")
    table.add_column("Nowe", justify="right", style="yellow")
    for r in stats["per_rozdzial"]:
        table.add_row(r["rozdzial"], str(r["total"]), str(r["opanowane"]), str(r["nowe"]))
    console.print(table)
    conn.close()


@app.command()
def metoda():
    """Wyjaśnia metodę zderzeniową i jak działa to narzędzie."""
    console.print(Panel.fit(_rich_markup(mnemonics.TEKST_METODY), title="📖 Metoda zderzeniowa"))


def _rich_markup(text: str) -> str:
    # proste [b]...[/b] już jest zgodne ze składnią rich, zwracamy 1:1
    return text


@app.command()
def iskra(id: int = typer.Argument(..., help="ID pojęcia (zobacz w trakcie sesji)")):
    """Losuje 'iskrę' inspiracji do zderzenia dla wskazanego pojęcia."""
    conn = _conn()
    row = storage.pobierz_koncept(conn, id)
    if row is None:
        console.print(f"[red]Nie znaleziono pojęcia o id {id}.[/red]")
        raise typer.Exit(code=1)
    i = mnemonics.losuj_iskre(row["temat"], row["fakt"])
    console.print(Panel(i.tekst, title=f"💥 Iskra dla #{id}: {row['temat']}", border_style="magenta"))
    conn.close()


@app.command()
def dodaj():
    """Dodaje własne pojęcie (i opcjonalnie od razu Twoje zderzenie)."""
    conn = _conn()
    rozdzialy_istniejace = storage.lista_rozdzialow(conn)
    if rozdzialy_istniejace:
        console.print("[dim]Istniejące rozdziały: " + ", ".join(rozdzialy_istniejace) + "[/dim]")
    rozdzial = Prompt.ask("Rozdział")
    temat = Prompt.ask("Temat / pojęcie")
    fakt = Prompt.ask("Kluczowy fakt do zapamiętania")
    mnemonik = Prompt.ask("Twoje zderzenie (możesz zostawić puste)", default="")
    concept_id = storage.dodaj_koncept(conn, rozdzial, temat, fakt, mnemonik or None)
    console.print(f"[green]Dodano pojęcie #{concept_id}.[/green]")
    conn.close()


@app.command()
def sesja(
    rozdzial: Optional[str] = typer.Option(None, "--rozdzial", "-r", help="Ogranicz do jednego rozdziału"),
    limit: int = typer.Option(20, "--limit", "-l", help="Maks. liczba zaległych powtórek w sesji"),
    nowe: int = typer.Option(8, "--nowe", "-n", help="Maks. liczba nowych pojęć wprowadzanych w sesji"),
):
    """Rozpoczyna sesję nauki: zaległe powtórki + nowe pojęcia."""
    conn = _conn()
    karty = storage.sesja_karty(conn, rozdzial, limit, nowe)

    if not karty:
        console.print(Panel.fit(
            "Brak zaległych powtórek i nowych pojęć na teraz. 🎉\n"
            "Wróć jutro, albo zawęź / poszerz sesję innym rozdziałem.",
            border_style="green",
        ))
        conn.close()
        return

    console.print(f"[bold]Dzisiejsza sesja: {len(karty)} kart.[/bold] "
                  f"[dim](Enter, żeby odsłonić odpowiedź; 1-4, żeby ocenić)[/dim]\n")

    licznik = {"powtorki": 0, "nowe": 0}

    for i, karta in enumerate(karty, start=1):
        jest_nowa = karta["due_date"] is None
        licznik["nowe" if jest_nowa else "powtorki"] += 1

        console.rule(f"[cyan]{i}/{len(karty)}[/cyan] · {karta['rozdzial']}")
        console.print(Panel(
            f"[bold]{karta['temat']}[/bold]",
            subtitle=f"#{karta['id']}" + ("  [yellow]NOWE[/yellow]" if jest_nowa else ""),
        ))
        Prompt.ask("[dim]Spróbuj sobie przypomnieć fakt i skojarzenie, potem Enter[/dim]", default="", show_default=False)

        console.print(Panel(karta["fakt"], title="Fakt", border_style="blue"))

        if karta["mnemonik"]:
            console.print(Panel(karta["mnemonik"], title="💥 Twoje zderzenie", border_style="magenta"))
        else:
            console.print("[dim]Nie masz jeszcze zderzenia dla tego pojęcia.[/dim]")
            chce = Confirm.ask("Chcesz je teraz wymyślić i zapisać?", default=True)
            if chce:
                if Confirm.ask("Potrzebujesz losowej iskry inspiracji?", default=False):
                    iskra_ = mnemonics.losuj_iskre(karta["temat"], karta["fakt"])
                    console.print(Panel(iskra_.tekst, border_style="magenta"))
                tekst = Prompt.ask("Twoje zderzenie", default="")
                if tekst:
                    storage.zapisz_mnemonik(conn, karta["id"], tekst)

        ocena = IntPrompt.ask(
            "Ocena: 1=Nie pamiętam  2=Trudne  3=Dobrze  4=Łatwo",
            choices=["1", "2", "3", "4"],
            show_choices=False,
        )
        nowy_stan = storage.zapisz_powtorke(conn, karta["id"], ocena)
        console.print(f"[dim]→ następna powtórka za {nowy_stan.interval} dni "
                      f"(łatwość {nowy_stan.ease})[/dim]\n")

    console.rule("[green]Koniec sesji[/green]")
    console.print(
        f"Powtórzone: [bold]{licznik['powtorki']}[/bold]   "
        f"Nowe: [bold]{licznik['nowe']}[/bold]"
    )
    conn.close()


@app.command()
def statystyki():
    """Pokazuje postępy nauki: passę dni, zaległości, opanowane pojęcia."""
    conn = _conn()
    s = storage.statystyki(conn)

    table = Table(title="Twoje postępy")
    table.add_column("Miara")
    table.add_column("Wartość", justify="right")
    table.add_row("Wszystkich pojęć w bazie", str(s["total"]))
    table.add_row("Zaległych powtórek dziś", str(s["zalegle"]))
    table.add_row("Nigdy nie ćwiczonych", str(s["nowe"]))
    table.add_row("Opanowanych (interwał ≥ 21 dni)", str(s["opanowane"]))
    table.add_row("Passa dni nauki", f"🔥 {s['streak']}")
    table.add_row("Łącznie dni z nauką", str(s["dni_nauki_lacznie"]))
    console.print(table)

    console.print()
    prog_table = Table(title="Postęp wg rozdziałów")
    prog_table.add_column("Rozdział", style="cyan")
    prog_table.add_column("Opanowane / wszystkie")
    for r in s["per_rozdzial"]:
        frac = r["opanowane"] / r["total"] if r["total"] else 0
        bar_len = 20
        pelne = round(frac * bar_len)
        bar = "█" * pelne + "░" * (bar_len - pelne)
        prog_table.add_row(r["rozdzial"], f"{bar}  {r['opanowane']}/{r['total']}")
    console.print(prog_table)
    conn.close()


@app.command()
def eksportuj(sciezka: str = typer.Argument("kopia_zapasowa.json")):
    """Eksportuje cały stan bazy (pojęcia + postęp + zderzenia) do pliku JSON."""
    conn = _conn()
    n = storage.eksportuj_do_json(conn, Path(sciezka))
    console.print(f"[green]Wyeksportowano {n} pojęć do {sciezka}[/green]")
    conn.close()


@app.command()
def reset(potwierdz: bool = typer.Option(False, "--tak", help="Pomija pytanie o potwierdzenie")):
    """Kasuje CAŁĄ bazę (pojęcia, postęp, zderzenia) i zaczyna od zera."""
    if not potwierdz:
        ok = Confirm.ask(
            "[red]To usunie wszystkie zapisane zderzenia i postęp. Na pewno?[/red]",
            default=False,
        )
        if not ok:
            console.print("Anulowano.")
            raise typer.Exit()
    if DB_PATH.exists():
        DB_PATH.unlink()
    console.print("[green]Baza wyczyszczona. Uruchom `python main.py importuj`, żeby zacząć od nowa.[/green]")


@app.command()
def skroty(
    skrot: Optional[str] = typer.Argument(None, help="Konkretny skrót, np. MPI"),
):
    """Słownik skrótów z pełnymi angielskimi nazwami i przykładami użycia."""
    from .acronyms import SKROTY

    if skrot:
        info = SKROTY.get(skrot.upper())
        if info is None:
            dostepne = ", ".join(sorted(SKROTY.keys()))
            console.print(f"[red]Nie znaleziono skrótu '{skrot.upper()}'.[/red]")
            console.print(f"[dim]Dostępne: {dostepne}[/dim]")
            raise typer.Exit(code=1)
        tresc = (
            f"[bold cyan]{skrot.upper()}[/bold cyan]  "
            f"[bold]{info['ang']}[/bold]\n"
            f"[yellow]{info.get('pol', '')}[/yellow]\n\n"
            f"{info['opis']}\n\n"
            f"[dim]─── Przykład ───[/dim]\n{info.get('przyklad', '—')}"
        )
        if info.get("uwaga"):
            tresc += f"\n\n[dim]Uwaga: {info['uwaga']}[/dim]"
        console.print(Panel.fit(tresc, title=f"🔤 {skrot.upper()}"))
        return

    table = Table(title="Słownik skrótów technicznych")
    table.add_column("Skrót", style="cyan", no_wrap=True)
    table.add_column("Pełna nazwa angielska")
    table.add_column("Polskie tłumaczenie", style="dim")
    for k in sorted(SKROTY.keys()):
        v = SKROTY[k]
        table.add_row(k, v["ang"], v.get("pol", "—"))
    console.print(table)
    console.print("[dim]Użyj: python main.py skroty MPI  — dla szczegółów konkretnego skrótu[/dim]")


@app.command()
def web(
    port: int = typer.Option(5000, "--port", "-p", help="Port serwera (domyślnie 5000)"),
    no_browser: bool = typer.Option(False, "--no-browser", help="Nie otwieraj przeglądarki automatycznie"),
):
    """Uruchamia interfejs webowy w przeglądarce (ta sama baza danych co GUI)."""
    from .web_app import uruchom
    console.print(
        f"[green]Serwer: http://localhost:{port}[/green]  "
        f"[dim](Ctrl+C żeby zatrzymać)[/dim]"
    )
    uruchom(port=port, otworz_przegladarke=not no_browser)


if __name__ == "__main__":
    app()
