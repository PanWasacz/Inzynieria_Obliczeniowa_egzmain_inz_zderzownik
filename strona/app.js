// Zderzeniownik — wersja statyczna (bez serwera). Postęp w localStorage tej przeglądarki.
import { STAN_POCZATKOWY, PO_NAUCE, OPANOWANE_OD, UMIEM, wynikOceny, nastepnaKarta, dataISO, passa } from './srs.js';

const KLUCZ = 'zderzeniownik.v1';
const $app = document.getElementById('app');

// ─────────────────────────────────────────── stan i dane

let bank = [];      // data/koncepty.json
let SKROTY = {};    // data/skroty.json
let stan = wczytajStan();
let biezaca = null; // { id, faza: 'nauka' | 'test' | 'fakt' } — pojęcie na pulpicie
let ostatnio = '';  // co stało się z poprzednią kartą

// powroty: [{ id, po }] — pokaż pojęcie znowu, gdy licznik obejrzanych kart dojdzie do `po`
function pustyStan() { return { postep: {}, wlasne: [], dni: [], powroty: [], licznik: 0 }; }
function wczytajStan() {
  try {
    const s = JSON.parse(localStorage.getItem(KLUCZ));
    if (s && typeof s === 'object') return { ...pustyStan(), ...s };
  } catch { /* uszkodzony wpis — zaczynamy od zera */ }
  return pustyStan();
}
function zapisz() { localStorage.setItem(KLUCZ, JSON.stringify(stan)); }

const klucz = (k) => `${k.rozdzial}|${k.temat}`;
const nrRozdzialu = (r) => parseInt(r, 10) || 999;

function koncepty() {
  return [...bank, ...stan.wlasne].map((k, i) => ({ ...k, nr: i + 1, id: klucz(k), p: stan.postep[klucz(k)] || null }));
}
const jestNowe = (k) => !k.p || !k.p.due;
const rozdzialy = () => [...new Set(koncepty().map((k) => k.rozdzial))].sort((a, b) => nrRozdzialu(a) - nrRozdzialu(b));

function statystyki() {
  const dzis = dataISO();
  const wszystkie = koncepty();
  const per = rozdzialy().map((r) => {
    const w = wszystkie.filter((k) => k.rozdzial === r);
    return { rozdzial: r, total: w.length, opanowane: w.filter((k) => k.p && k.p.interval >= OPANOWANE_OD).length, nowe: w.filter(jestNowe).length };
  });
  return {
    total: wszystkie.length,
    nowe: wszystkie.filter(jestNowe).length,
    zalegle: wszystkie.filter((k) => !jestNowe(k) && k.p.due <= dzis).length,
    opanowane: wszystkie.filter((k) => k.p && k.p.interval >= OPANOWANE_OD).length,
    per,
    passa: passa(stan.dni, dzis),
    dniLacznie: new Set(stan.dni).size,
  };
}

// ─────────────────────────────────────────── pomocnicze

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const losuj = (t) => t[Math.floor(Math.random() * t.length)];
function skrotyW(tekst) {
  return Object.keys(SKROTY).filter((k) => new RegExp(`(^|[^A-Za-z0-9])${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^A-Za-z0-9]|$)`).test(tekst));
}
function ustawTytul(t) { document.title = t ? `${t} · Zderzeniownik` : 'Zderzeniownik'; }

// ─────────────────────────────────────────── widoki

function widokPulpit() {
  const s = statystyki();
  ustawTytul('');
  const liczba = (n, opis, klasa = '') => `<div><dt>${opis}</dt><dd class="${klasa}">${n}</dd></div>`;
  const pas = (r) => {
    const wTrakcie = r.total - r.opanowane - r.nowe;
    const szer = (n) => `style="width:${(100 * n) / r.total}%"`;
    return `<li><div class="pasek-opis"><span>${esc(r.rozdzial)}</span><span class="muted">${r.total - r.nowe}/${r.total}</span></div>
      <div class="pasek" role="img" aria-label="opanowane ${r.opanowane}, w trakcie ${wTrakcie}, nowe ${r.nowe}"><i class="opanowane" ${szer(r.opanowane)}></i><i class="w-trakcie" ${szer(wTrakcie)}></i></div></li>`;
  };
  return `
    <h1 class="ukryty">Nauka</h1>
    <div class="pulpit">
      <div>${widokKarta()}<p class="ostatnio muted" role="status">${esc(ostatnio)}</p></div>
      <dl class="liczby">
        ${liczba(s.passa, 'dni z rzędu', 'kolor-zderzenie')}
        ${liczba(s.zalegle, 'zaległe na dziś')}
        ${liczba(s.opanowane, `opanowane (≥ ${OPANOWANE_OD} dni)`)}
        ${liczba(s.nowe, 'jeszcze nietknięte')}
      </dl>
    </div>
    <section class="rozdzialy">
      <div class="naglowek-sekcji"><h2>Postęp według rozdziałów</h2>
        <p class="legenda muted"><i class="opanowane"></i>opanowane <i class="w-trakcie"></i>w trakcie</p></div>
      <ul>${s.per.map(pas).join('')}</ul>
      <p class="muted maly">Dni z nauką: ${s.dniLacznie} · wszystkich pojęć: ${s.total}</p>
    </section>`;
}

function biezacaKarta() {
  const karty = koncepty();
  let k = biezaca && karty.find((x) => x.id === biezaca.id);
  if (!k) {
    k = nastepnaKarta(karty, stan.powroty, stan.licznik, dataISO());
    biezaca = k && { id: k.id, faza: jestNowe(k) && !stan.powroty.some((x) => x.id === k.id) ? 'nauka' : 'test' };
  }
  return k;
}

const proza = (s) => esc(s).replace(/ - /g, ' – ');

// fakty to wyliczenia po średnikach — jako lista czyta się je szybciej (średniki w nawiasach zostają)
function faktHTML(fakt) {
  const czesci = fakt.split(/;\s+(?![^(]*\))/).map(proza);
  return czesci.length === 1 ? `<p>${czesci[0]}</p>` : `<ul>${czesci.map((c) => `<li>${c}</li>`).join('')}</ul>`;
}

// $…$ to LaTeX (KaTeX z index.html), reszta linii to zwykły tekst; bez KaTeX-a zostaje surowy zapis, żeby karta działała
const wzory = (linia) => linia.split('$').map((c, i) => (i % 2 && window.katex ? katex.renderToString(`\\displaystyle ${c}`, { throwOnError: false }) : proza(c))).join('');

// przykład: ze wzorami — każda linia osobno; wielolinijkowy bez wzorów to kod, zostaje z odstępami jak w edytorze
function przykladHTML(p) {
  if (p.includes('$')) return `<div class="wzory">${p.split('\n').map((l) => `<p>${wzory(l)}</p>`).join('')}</div>`;
  return p.includes('\n') ? `<pre>${esc(p)}</pre>` : `<p>${proza(p)}</p>`;
}
function teoriaHTML({ teoria, przyklad }) {
  return (teoria ? `<div class="etykieta">O co chodzi</div><p>${proza(teoria)}</p>` : '')
    + (przyklad ? `<div class="etykieta">Przykład</div>${przykladHTML(przyklad)}` : '');
}

function kiedyWroci({ powrot, due }) {
  if (powrot) return `za ${powrot} ${powrot < 5 ? 'karty' : 'kart'}`;
  const dni = Math.round((new Date(due) - new Date(dataISO())) / 864e5);
  return dni === 1 ? 'jutro' : `za ${dni} dni`;
}

function widokKarta() {
  const k = biezacaKarta();
  if (!k) {
    const kiedy = koncepty().map((x) => x.p.due).sort()[0];
    return `<article class="karta-nauki pusta"><h2>Na dziś wszystko</h2>
      <p>Najbliższa powtórka: <strong>${esc(kiedy)}</strong>. Pojęcie wróci samo, gdy zacznie umykać z pamięci.</p></article>`;
  }
  const { faza } = biezaca;
  const [temat, uwaga] = k.temat.split(/ — (?=UWAGA)/);
  const rodzaj = faza === 'nauka' ? 'Nowe pojęcie' : jestNowe(k) ? 'Pierwszy test' : k.p.due > dataISO() ? 'Utrwalenie' : 'Powtórka';
  const skr = faza === 'test' ? [] : skrotyW(`${k.temat} ${k.fakt}`); // w teście rozwinięcie skrótu zdradzałoby odpowiedź
  const mn = k.p?.mnemonik || '';
  const umiem = `<button class="btn btn-umiem" data-akcja="ocena" data-ocena="${UMIEM}">Już to umiem <kbd>${UMIEM}</kbd></button>`;
  const dol = faza === 'test'
    ? `<div class="pole-faktu zakryte"><p>Przypomnij sobie fakt, zanim go odsłonisz.</p>
        <button class="btn btn-primary" data-akcja="odslon" data-fokus>Odsłoń fakt <kbd>spacja</kbd></button></div>`
    : `<div class="pole-faktu ${faza === 'fakt' ? 'zderz' : ''}" ${faza === 'fakt' ? 'tabindex="-1" data-fokus' : ''}>
        <div class="etykieta">Fakt</div>${faktHTML(k.fakt)}
        ${skr.length ? `<div class="skroty-karty">${skr.map((s) => `<a class="znaczek" href="#/skroty/${encodeURIComponent(s)}" title="${esc(SKROTY[s].ang)}">${esc(s)}</a>`).join('')}</div>` : ''}
      </div>
      ${k.teoria || k.przyklad ? `<div class="teoria">${teoriaHTML(k)}</div>` : ''}
      <details class="zderzenie" ${mn ? 'open' : ''}>
        <summary>${mn ? 'Twoje zderzenie' : 'Dopisz zderzenie (skojarzenie)'}</summary>
        <textarea id="mnemonik" rows="3" aria-label="Zderzenie" placeholder="Absurdalna scena łącząca pojęcie z faktem…">${esc(mn)}</textarea>
        <button class="btn btn-ghost" data-akcja="iskra">Wylosuj iskrę</button>
        <p id="iskra" class="iskra" hidden></p>
      </details>
      ${faza === 'nauka'
    ? '<div class="stopka-nauki"><button class="btn btn-primary" data-akcja="dalej" data-fokus>Przeczytane, dalej <kbd>spacja</kbd></button>' + umiem + '</div>'
    : `<div class="oceny" role="group" aria-label="Jak poszło?">${[['Nie pamiętam', 'zle'], ['Trudne', 'trudne'], ['Dobrze', 'dobrze'], ['Łatwo', 'latwo']].map(([opis, klasa], i) =>
      `<button class="ocena ${klasa}" data-akcja="ocena" data-ocena="${i + 1}"><span>${opis} <kbd>${i + 1}</kbd></span><small>${kiedyWroci(wynikOceny(k.p, i + 1, dataISO()))}</small></button>`).join('')}</div><div class="stopka-nauki">${umiem}</div>`}`;
  return `
    <article class="karta-nauki">
      <header class="pole-pojecia">
        <div class="etykieta">${rodzaj}${uwaga ? '<span class="blad">częsty błąd</span>' : ''}</div>
        <h2>${esc(temat)}</h2>
        <p>${esc(k.rozdzial)}</p>
      </header>
      ${dol}
    </article>`;
}

function nastepna(k, powrot, opis) {
  stan.licznik++;
  stan.powroty = stan.powroty.filter((x) => x.id !== k.id);
  if (powrot) stan.powroty.push({ id: k.id, po: stan.licznik + powrot });
  zapisz();
  ostatnio = `„${k.temat.split(' — UWAGA')[0]}” wróci ${opis}.`;
  biezaca = null;
  renderKarty();
}
function dalej() {
  nastepna(biezacaKarta(), PO_NAUCE, `jako test ${kiedyWroci({ powrot: PO_NAUCE })}`);
}
function odslon() { biezaca.faza = 'fakt'; renderKarty(); }
function ocen(ocena) {
  const k = biezacaKarta();
  const dzis = dataISO();
  const { powrot, ...srs } = wynikOceny(k.p, ocena, dzis);
  stan.postep[k.id] = { mnemonik: '', ...k.p, ...srs, last: new Date().toISOString() };
  if (!stan.dni.includes(dzis)) stan.dni.push(dzis);
  nastepna(k, powrot, kiedyWroci({ powrot, due: srs.due }));
}
function zapiszZderzenie(tekst) {
  const k = biezacaKarta();
  stan.postep[k.id] = { ...STAN_POCZATKOWY, due: null, last: null, ...k.p, mnemonik: tekst.trim() };
  zapisz();
}

function widokDodaj(komunikat = '') {
  ustawTytul('Dodaj pojęcie');
  return `
    <h1>Dodaj pojęcie</h1>
    <p class="muted podtytul">Własne pojęcia (np. z wykładu) zapisują się tylko w tej przeglądarce i trafiają do kopii zapasowej.</p>
    ${komunikat}
    <section class="karta">
      <form id="form-dodaj" class="formularz">
        <label>Rozdział <input name="rozdzial" list="lista-rozdzialow" required placeholder="np. 4. Algorytmy i struktury danych"></label>
        <datalist id="lista-rozdzialow">${rozdzialy().map((r) => `<option value="${esc(r)}">`).join('')}</datalist>
        <label>Temat (pojęcie) <input name="temat" required></label>
        <label>Kluczowy fakt <textarea name="fakt" rows="3" required></textarea></label>
        <label>Zderzenie (opcjonalnie) <textarea name="mnemonik" rows="2"></textarea></label>
        <button class="btn btn-primary" type="submit">Dodaj</button>
      </form>
    </section>`;
}

// iskry — kopia list z app/mnemonics.py
const POSTACIE = ['neonowy robot', 'gigantyczny krab', 'świecąca meduza', 'rozwścieczony flaming', 'malutki smok', 'chodząca kanapka', 'ośmiornica w garniturze', 'wampir na deskorolce', 'duch w za dużym płaszczu', 'kot-ninja', 'gadający kaktus', 'elektryczny jeż', 'brodaty pingwin', 'robot-kelner', 'świecący dinozaur', 'chmura z oczami'];
const CZASOWNIKI = ['robi absurdalny piruet', 'nagle eksploduje konfetti', 'zaczyna tańczyć jak szalona', 'rozpływa się w kałużę', 'rośnie do rozmiarów budynku', 'kurczy się do rozmiaru pchły', 'zaczyna świecić na zielono', 'wydaje przeraźliwy pisk', 'robi salto do tyłu', 'zamienia się w chmurę dymu', 'zaczyna się trząść jak galareta', 'wystrzeliwuje w powietrze', 'zapada się pod ziemię', 'zaczyna płakać confetti zamiast łez', 'obraca się jak bąk', 'nagle zamarza w bezruchu', 'eksploduje brokatem', 'zaczyna żonglować własnymi rękami'];
const WZMACNIACZE = ['neonowy', 'gigantyczny, wielkości bloku', 'malutki jak ziarnko grochu', 'cuchnący', 'lepki od miodu', 'oślepiająco błyszczący', 'skrzypiący jak stare drzwi', 'dymiący', 'lodowaty', 'gumowy i odbijający się', 'metaliczny', 'fosforyzujący na zielono'];
const MIEJSCA = ['na środku Rynku Głównego w Krakowie', 'w Twojej kuchni', 'na dachu budynku AGH', 'we wnętrzu procesora, między tranzystorami', 'na scenie podczas koncertu', 'w akwarium pełnym ryb', 'na torze wyścigowym F1', 'w nieważkości, w kosmosie', 'w Twoim plecaku', 'na środku boiska podczas meczu', 'w windzie, która utknęła', 'na patelni na Twojej kuchence'];
const DZWIEKI = ['z ogłuszającym hukiem', 'z piskiem opon', 'z brzękiem tłuczonego szkła', 'w kompletnej ciszy, co jest jeszcze bardziej niepokojące', 'z basowym dudnieniem, które czujesz w klatce piersiowej', 'z chichotem, który nie powinien tam wybrzmiewać'];

function skrocHaslo(fakt, limit = 42, minDl = 14) {
  let c = fakt.split(/[;:—–]| - | UWAGA| \(/)[0].trim();
  if (c.length < minDl) c = fakt.trim();
  if (c.length > limit) c = (c.slice(0, limit).replace(/\s+\S*$/, '') || c.slice(0, limit)) + '…';
  return c || fakt.slice(0, limit);
}
function iskra(k) {
  return `Wciel „${k.temat}” w postać: ${losuj(POSTACIE)}. Ta postać (${losuj(WZMACNIACZE)}) ${losuj(CZASOWNIKI)}, ${losuj(MIEJSCA)}, ${losuj(DZWIEKI)}, i w tej samej chwili krzyczy do Ciebie: „${skrocHaslo(k.fakt)}”. Dopisz WŁASNY, jeszcze dziwniejszy szczegół, który połączy to z całym faktem.`;
}

// kształty cyfr — kopia z app/digit_shapes.py
const KSZTALTY = { 0: 'jajko / kółko', 1: 'świeca / ołówek', 2: 'łabędź', 3: 'uszy myszki / okulary', 4: 'krzesło / żaglówka', 5: 'hak', 6: 'wężyk / wisiorek', 7: 'kosa / flaga na maszcie', 8: 'bałwan / klepsydra', 9: 'balon na sznurku' };

function widokMetoda() {
  ustawTytul('Metoda i liczby');
  return `
    <h1>Metoda zderzeniowa i liczby</h1>
    <div class="dwie-kolumny">
      <section class="karta tekst">
        <h2>Jak działa metoda</h2>
        <p>Żeby zapamiętać dwie rzeczy razem, zamieniasz je w <strong>jeden absurdalny, ruchomy obraz</strong>, w którym oba elementy dosłownie na siebie wpadają. Im dziwniejszy, bardziej przesadzony i wielozmysłowy obraz, tym mocniej się klei (klasyczna „metoda łączenia”, link method).</p>
        <p><strong>Kluczowa zasada:</strong> obraz buduj wokół 1–3 krótkich, łatwych do wyobrażenia słów-kluczy, a nie wokół całego zdania definicji. „Dijkstra + nieujemne wagi” da się wyobrazić, akapit o poprawności algorytmu — nie.</p>
        <ol>
          <li>Program pokazuje <strong>pojęcie</strong> i <strong>kluczowy fakt</strong>, który trzeba do niego przykleić.</li>
          <li>Wymyślasz <strong>własny</strong> obraz zderzenia: ruch, przesada, zmysły, absurd, Ty w środku sceny.</li>
          <li>Gdy utkniesz, przycisk „Wylosuj iskrę” da postać dla pojęcia i krótkie hasło z faktu. To zapałka, nie gotowe skojarzenie.</li>
          <li>Resztą zajmuje się algorytm SM-2 (jak w Anki): pojęcie wraca dokładnie wtedy, gdy zaczyna umykać.</li>
        </ol>
      </section>
      <section class="karta">
        <h2>System kształtów cyfr</h2>
        <div class="cyfry">${Object.entries(KSZTALTY).map(([c, k]) => `<div class="cyfra"><span>${c}</span>${esc(k)}</div>`).join('')}</div>
        <label class="muted" for="liczba">Wpisz liczbę z materiału (np. 65535, 1024, 127):</label>
        <input id="liczba" inputmode="numeric" placeholder="Liczba…" autocomplete="off">
        <div id="wynik-cyfr" class="wynik-cyfr" hidden></div>
      </section>
    </div>`;
}

function widokSkroty() {
  ustawTytul('Słownik skrótów');
  return `
    <h1>Słownik skrótów</h1>
    <p class="muted podtytul">${Object.keys(SKROTY).length} skrótów z pełną nazwą, opisem i przykładem.</p>
    <input id="szukaj-skrot" type="search" placeholder="Szukaj… (np. MPI, Message, CFD)" aria-label="Szukaj skrótu" class="szukaj">
    <section class="karta bez-paddingu"><table class="tabela"><thead><tr><th>Skrót</th><th>Pełna nazwa</th><th class="tylko-szeroki">Po polsku</th></tr></thead>
      <tbody id="lista-skrotow">${wierszeSkrotow('')}</tbody></table></section>`;
}
function wierszeSkrotow(q) {
  q = q.trim().toUpperCase();
  const w = Object.entries(SKROTY).filter(([k, v]) => !q || k.toUpperCase().includes(q) || v.ang.toUpperCase().includes(q) || (v.pol || '').toUpperCase().includes(q))
    .sort(([a], [b]) => a.localeCompare(b));
  if (!w.length) return `<tr><td colspan="3" class="muted">Brak skrótów pasujących do „${esc(q)}”.</td></tr>`;
  return w.map(([k, v]) => `<tr><td><a class="skrot" href="#/skroty/${encodeURIComponent(k)}">${esc(k)}</a></td><td>${esc(v.ang)}</td><td class="muted tylko-szeroki">${esc(v.pol)}</td></tr>`).join('');
}
function widokSkrot(nazwa) {
  const v = SKROTY[nazwa];
  if (!v) { location.hash = '#/skroty'; return ''; }
  ustawTytul(nazwa);
  return `
    <p><a class="muted" href="#/skroty">← Słownik skrótów</a></p>
    <article class="karta">
      <div class="naglowek-skrotu"><div class="skrot duzy">${esc(nazwa)}</div><div><div class="pogrubione">${esc(v.ang)}</div><div class="muted">${esc(v.pol)}</div></div></div>
      <h2 class="etykieta">Opis</h2><p>${esc(v.opis)}</p>
      <h2 class="etykieta">Przykład</h2><pre>${esc(v.przyklad)}</pre>
      ${v.uwaga ? `<h2 class="etykieta">Uwaga / kontekst</h2><p class="muted">${esc(v.uwaga)}</p>` : ''}
    </article>`;
}

function widokDane(komunikat = '') {
  ustawTytul('Kopia zapasowa');
  const n = Object.keys(stan.postep).length;
  return `
    <h1>Kopia zapasowa</h1>
    <p class="muted podtytul">Postęp jest zapisany <strong>tylko w tej przeglądarce</strong> (localStorage). Wyczyszczenie danych strony go usunie — eksportuj co jakiś czas.</p>
    ${komunikat}
    <section class="karta">
      <h2>Eksport</h2>
      <p class="muted">Pojęcia z postępem: ${n} · własne pojęcia: ${stan.wlasne.length} · dni nauki: ${new Set(stan.dni).size}</p>
      <button class="btn btn-primary" data-akcja="eksport">Pobierz kopię (JSON)</button>
    </section>
    <section class="karta">
      <h2>Import</h2>
      <p class="muted">Przyjmuje kopię z tej strony albo plik z <code>python main.py eksportuj kopia.json</code> (wersja okienkowa/terminalowa). Postęp z pliku nadpisuje postęp tych samych pojęć.</p>
      <input type="file" id="plik-importu" accept=".json,application/json">
    </section>
    <section class="karta">
      <h2>Reset</h2>
      <button class="btn btn-danger" data-akcja="reset">Usuń cały postęp z tej przeglądarki</button>
    </section>`;
}

function importuj(dane) {
  const bankKlucze = new Set(bank.map(klucz));
  let n = 0;
  if (Array.isArray(dane)) {
    // format `python main.py eksportuj` — wiersze tabeli concepts
    for (const w of dane) {
      if (!w || typeof w.rozdzial !== 'string' || typeof w.temat !== 'string') throw new Error('nieznany format pliku');
      const id = klucz(w);
      if (!bankKlucze.has(id) && !stan.wlasne.some((x) => klucz(x) === id)) stan.wlasne.push({ rozdzial: w.rozdzial, temat: w.temat, fakt: String(w.fakt || '') });
      if (w.due_date || w.mnemonik) {
        stan.postep[id] = { ease: Number(w.ease) || 2.5, interval: Number(w.interval) || 0, repetitions: Number(w.repetitions) || 0, due: w.due_date || null, last: w.last_reviewed || null, mnemonik: w.mnemonik || '' };
        n++;
      }
    }
  } else if (dane && typeof dane.postep === 'object' && Array.isArray(dane.wlasne) && Array.isArray(dane.dni)) {
    Object.assign(stan.postep, dane.postep);
    for (const w of dane.wlasne) if (!stan.wlasne.some((x) => klucz(x) === klucz(w))) stan.wlasne.push(w);
    stan.dni = [...new Set([...stan.dni, ...dane.dni])];
    n = Object.keys(dane.postep).length;
  } else {
    throw new Error('nieznany format pliku');
  }
  biezaca = null;
  zapisz();
  return n;
}

// ─────────────────────────────────────────── routing i zdarzenia

function render(komunikat) {
  const [, trasa = '', arg] = location.hash.split('/');
  const widoki = { '': widokPulpit, dodaj: widokDodaj, metoda: widokMetoda, skroty: arg ? () => widokSkrot(decodeURIComponent(arg)) : widokSkroty, dane: widokDane };
  const html = (widoki[trasa] || widokPulpit)(komunikat);
  if (html) $app.innerHTML = html;
  const aktywna = widoki[trasa] ? trasa : '';
  document.querySelectorAll('nav a').forEach((a) => (a.dataset.trasa === aktywna ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
}
const naPulpicie = () => !!$app.querySelector('.karta-nauki');
function renderKarty() {
  render();
  $app.querySelector('[data-fokus]')?.focus({ preventScroll: true });
  if ($app.getBoundingClientRect().top < 0) scrollTo(0, 0); // na telefonie oceny są nisko — nowa karta ma zacząć się od góry
}
const komunikat = (typ, tekst) => `<div class="alert alert-${typ}">${esc(tekst)}</div>`;

$app.addEventListener('click', (e) => {
  const b = e.target.closest('[data-akcja]');
  if (!b) return;
  const a = b.dataset.akcja;
  if (a === 'dalej') dalej();
  else if (a === 'odslon') odslon();
  else if (a === 'ocena') ocen(+b.dataset.ocena);
  else if (a === 'iskra') { const el = document.getElementById('iskra'); el.textContent = iskra(biezacaKarta()); el.hidden = false; b.textContent = 'Losuj jeszcze raz'; }
  else if (a === 'eksport') {
    const url = URL.createObjectURL(new Blob([JSON.stringify(stan, null, 2)], { type: 'application/json' }));
    Object.assign(document.createElement('a'), { href: url, download: `zderzeniownik_kopia_${dataISO()}.json` }).click();
    URL.revokeObjectURL(url);
  } else if (a === 'reset' && confirm('Na pewno usunąć cały postęp, zderzenia i własne pojęcia z tej przeglądarki? Tego nie da się cofnąć.')) {
    stan = pustyStan();
    biezaca = null;
    ostatnio = '';
    zapisz();
    render(komunikat('ok', 'Postęp usunięty.'));
  }
});

$app.addEventListener('submit', (e) => {
  e.preventDefault();
  const f = Object.fromEntries(new FormData(e.target).entries());
  if (e.target.id === 'form-dodaj') {
    const k = { rozdzial: f.rozdzial.trim(), temat: f.temat.trim(), fakt: f.fakt.trim() };
    if (!k.rozdzial || !k.temat || !k.fakt) return render(komunikat('danger', 'Uzupełnij rozdział, temat i fakt.'));
    if (koncepty().some((x) => x.id === klucz(k))) return render(komunikat('danger', 'Takie pojęcie już jest w tym rozdziale.'));
    stan.wlasne.push(k);
    if (f.mnemonik.trim()) stan.postep[klucz(k)] = { ...STAN_POCZATKOWY, due: null, last: null, mnemonik: f.mnemonik.trim() };
    zapisz();
    render(komunikat('ok', `Dodano: ${k.temat}`));
  }
});

$app.addEventListener('input', (e) => {
  if (e.target.id === 'szukaj-skrot') document.getElementById('lista-skrotow').innerHTML = wierszeSkrotow(e.target.value);
  if (e.target.id === 'liczba') {
    const cyfry = [...e.target.value].filter((c) => /\d/.test(c));
    const out = document.getElementById('wynik-cyfr');
    out.hidden = !cyfry.length;
    out.innerHTML = cyfry.map((c) => `<div class="cyfra-wynik"><span>${c}</span>${esc(KSZTALTY[c])}</div>`).join('<span class="muted plus">+</span>')
      + '<p class="muted">Połącz te obrazy zderzeniem — tak jak zwykłe pojęcia.</p>';
  }
});

$app.addEventListener('change', async (e) => {
  if (e.target.id === 'mnemonik') return zapiszZderzenie(e.target.value);
  if (e.target.id !== 'plik-importu' || !e.target.files[0]) return;
  try {
    const n = importuj(JSON.parse(await e.target.files[0].text()));
    render(komunikat('ok', `Zaimportowano postęp ${n} pojęć.`));
  } catch (err) {
    render(komunikat('danger', `Nie udało się zaimportować: ${err.message}`));
  }
});

document.addEventListener('keydown', (e) => {
  if (!naPulpicie() || !biezaca || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (['TEXTAREA', 'INPUT', 'SELECT'].includes(e.target.tagName)) return;
  if (e.key === ' ' || e.key === 'Enter') {
    // na przycisku spacja/Enter i tak wywoła jego kliknięcie — nie dubluj akcji
    if (['BUTTON', 'A', 'SUMMARY'].includes(e.target.tagName) || biezaca.faza === 'fakt') return;
    e.preventDefault();
    if (biezaca.faza === 'nauka') dalej(); else odslon();
  } else if ((biezaca.faza === 'fakt' && ['1', '2', '3', '4'].includes(e.key)) || (biezaca.faza !== 'test' && e.key === String(UMIEM))) {
    ocen(+e.key);
  }
});

window.addEventListener('hashchange', () => render());

// ─────────────────────────────────────────── start

try {
  [bank, SKROTY] = await Promise.all(['data/koncepty.json', 'data/skroty.json'].map(async (u) => {
    const r = await fetch(u);
    if (!r.ok) throw new Error(`${u}: HTTP ${r.status}`);
    return r.json();
  }));
  render();
} catch (err) {
  $app.innerHTML = `<div class="alert alert-danger">Nie udało się wczytać danych (${esc(err.message)}). Otwierasz plik bezpośrednio z dysku? Uruchom w folderze projektu <code>python -m http.server</code> i wejdź na <code>http://localhost:8000</code>.</div>`;
}
