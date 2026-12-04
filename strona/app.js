// Zderzeniownik — wersja statyczna (bez serwera). Postęp w localStorage tej przeglądarki.
import { nastepnyStan, STAN_POCZATKOWY, dataISO, dodajDni, passa } from './srs.js';

const KLUCZ = 'zderzeniownik.v1';
const OPANOWANE_OD = 21; // dni interwału, jak w app/storage.py
const $app = document.getElementById('app');

// ─────────────────────────────────────────── stan i dane

let bank = [];      // data/koncepty.json
let SKROTY = {};    // data/skroty.json
let stan = wczytajStan();
let sesja = null;   // { ids, idx, faza, ctPow, ctNowe }

function wczytajStan() {
  try {
    const s = JSON.parse(localStorage.getItem(KLUCZ));
    if (s && typeof s === 'object') return { postep: s.postep || {}, wlasne: s.wlasne || [], dni: s.dni || [] };
  } catch { /* uszkodzony wpis — zaczynamy od zera */ }
  return { postep: {}, wlasne: [], dni: [] };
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
const pogrub = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
const losuj = (t) => t[Math.floor(Math.random() * t.length)];
function tasuj(t) {
  const a = [...t];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function skrotyW(tekst) {
  return Object.keys(SKROTY).filter((k) => new RegExp(`(^|[^A-Za-z0-9])${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^A-Za-z0-9]|$)`).test(tekst));
}
function ustawTytul(t) { document.title = t ? `${t} · Zderzeniownik` : 'Zderzeniownik'; }

// ─────────────────────────────────────────── widoki

function widokDashboard() {
  const s = statystyki();
  ustawTytul('Dashboard');
  const pas = (r) => {
    const pct = r.total ? Math.round((100 * r.opanowane) / r.total) : 0;
    const kolor = pct >= 75 ? 'ok' : pct >= 40 ? 'warn' : pct > 0 ? 'danger' : 'muted';
    return `<div class="pasek-wiersz">
      <div class="pasek-opis"><span>${esc(r.rozdzial)}</span>
        <span class="muted">${r.opanowane}/${r.total}${r.nowe ? ` <span class="znaczek">${r.nowe} nowe</span>` : ''}</span></div>
      <div class="pasek" role="progressbar" aria-label="${esc(r.rozdzial)}" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100">
        <div class="pasek-wypelnienie tlo-${kolor}" style="width:${pct}%"></div></div></div>`;
  };
  const alert = s.zalegle > 0
    ? `<div class="alert alert-warn"><span>Masz <strong>${s.zalegle}</strong> powtórek na dziś.</span><a class="btn btn-warn" href="#/sesja">Ćwicz teraz →</a></div>`
    : s.nowe > 0
      ? `<div class="alert alert-ok"><span>Brak zaległości. Czeka ${s.nowe} nowych pojęć.</span><a class="btn btn-ok" href="#/sesja">Nowe pojęcia →</a></div>`
      : `<div class="alert alert-ok"><span>Wszystko opanowane na dziś. Wróć jutro.</span></div>`;
  return `
    <h1>Dashboard</h1>
    <p class="muted podtytul">Wracaj codziennie — powtórki są rozłożone tak, żeby trafiały w moment zapominania.</p>
    <div class="kafle">
      <div class="karta kafel"><div class="liczba kolor-danger">${s.passa}</div><div class="muted">dni z rzędu</div></div>
      <div class="karta kafel"><div class="liczba kolor-warn">${s.zalegle}</div><div class="muted">do powtórki dziś</div></div>
      <div class="karta kafel"><div class="liczba kolor-ok">${s.opanowane}</div><div class="muted">opanowane (≥${OPANOWANE_OD} dni)</div></div>
      <div class="karta kafel"><div class="liczba kolor-accent">${s.nowe}</div><div class="muted">jeszcze nietknięte</div></div>
    </div>
    ${alert}
    <section class="karta">
      <h2>Postęp według rozdziałów</h2>
      ${s.per.map(pas).join('')}
      <p class="muted stopka-karty">Dni z nauką: <strong>${s.dniLacznie}</strong> · Wszystkich pojęć: <strong>${s.total}</strong></p>
    </section>`;
}

function widokSesja() {
  ustawTytul('Sesja nauki');
  return `
    <h1>Sesja nauki</h1>
    <p class="muted podtytul">Nowe pojęcie najpierw poznajesz, a dopiero potem program testuje pamięć.</p>
    <section class="karta">
      <h2 class="kolor-warn">Szybki start</h2>
      <p class="muted">Zaległe powtórki, a resztę limitu dopełniają nowe pojęcia.</p>
      <div class="rzad">${[3, 5, 10, 15, 20].map((n) => `<button class="btn btn-warn" data-akcja="szybka" data-n="${n}">${n} kart</button>`).join('')}</div>
    </section>
    <section class="karta">
      <h2 class="kolor-accent">Własna sesja</h2>
      <form id="form-sesja" class="formularz">
        <label>Rozdział
          <select name="rozdzial"><option value="">Wszystkie rozdziały</option>
            ${rozdzialy().map((r) => `<option>${esc(r)}</option>`).join('')}</select></label>
        <div class="rzad">
          <label>Maks. zaległych powtórek <input type="number" name="limit" value="20" min="0" max="500"></label>
          <label>Maks. nowych pojęć <input type="number" name="nowe" value="8" min="0" max="200"></label>
        </div>
        <button class="btn btn-primary" type="submit">▶ Rozpocznij sesję</button>
      </form>
    </section>`;
}

function zacznijSesje(rozdzial, limitPow, limitNowe) {
  const dzis = dataISO();
  const w = koncepty().filter((k) => !rozdzial || k.rozdzial === rozdzial);
  const powtorki = w.filter((k) => !jestNowe(k) && k.p.due <= dzis).sort((a, b) => a.p.due.localeCompare(b.p.due)).slice(0, limitPow);
  const nowe = tasuj(w.filter(jestNowe)).slice(0, Math.max(0, limitNowe));
  sesja = { ids: [...powtorki, ...nowe].map((k) => k.id), idx: 0, faza: null, ctPow: 0, ctNowe: 0 };
  location.hash = sesja.ids.length ? '#/karta' : '#/koniec';
}

function biezacaKarta() {
  if (!sesja || sesja.idx >= sesja.ids.length) return null;
  return koncepty().find((k) => k.id === sesja.ids[sesja.idx]) || null;
}

function widokKarta() {
  const k = biezacaKarta();
  if (!k) { location.hash = '#/koniec'; return ''; }
  const nowa = jestNowe(k);
  if (!sesja.faza) sesja.faza = nowa ? 'nauka' : 'test';
  const { idx, ids, faza } = sesja;
  ustawTytul(`Karta ${idx + 1}/${ids.length}`);
  const skr = skrotyW(`${k.temat} ${k.fakt}`);
  const fakt = `<div class="fakt"><div class="etykieta">FAKT</div>${esc(k.fakt)}</div>`;
  let srodek;
  if (faza === 'nauka') {
    srodek = `${fakt}<button class="btn btn-warn" data-akcja="test" autofocus>Zapamiętane, przetestuj mnie → <kbd>spacja</kbd></button>`;
  } else if (faza === 'test') {
    srodek = `<p class="muted kursywa">Spróbuj przypomnieć sobie fakt, zanim go odsłonisz…</p>
      <button class="btn btn-primary" data-akcja="odslon" autofocus>Odsłoń odpowiedź <kbd>spacja</kbd></button>`;
  } else {
    const mn = k.p?.mnemonik || '';
    srodek = `${fakt}
      <div class="zderzenie">
        <label class="etykieta kolor-info" for="mnemonik">ZDERZENIE — ${mn ? 'Twoje skojarzenie (możesz poprawić)' : 'wpisz własne skojarzenie (opcjonalnie)'}</label>
        <textarea id="mnemonik" rows="3" placeholder="Absurdalna scena łącząca pojęcie z faktem…">${esc(mn)}</textarea>
        <button class="btn btn-ghost" data-akcja="iskra">🎲 Wylosuj iskrę</button>
        <div id="iskra" class="iskra" hidden></div>
      </div>
      <p class="muted">Jak poszło? <span class="podpowiedz">klawisze 1–4</span></p>
      <div class="oceny">
        <button class="btn btn-danger" data-akcja="ocena" data-ocena="1">Nie pamiętam <kbd>1</kbd></button>
        <button class="btn btn-warn" data-akcja="ocena" data-ocena="2">Trudne <kbd>2</kbd></button>
        <button class="btn btn-primary" data-akcja="ocena" data-ocena="3">Dobrze <kbd>3</kbd></button>
        <button class="btn btn-ok" data-akcja="ocena" data-ocena="4">Łatwo <kbd>4</kbd></button>
      </div>`;
  }
  return `
    <div class="postep-sesji">
      <span>Karta <strong>${idx + 1}</strong>/${ids.length}</span>
      <div class="pasek"><div class="pasek-wypelnienie tlo-accent" style="width:${Math.round((100 * idx) / ids.length)}%"></div></div>
      <span>powtórzone: ${sesja.ctPow} · nowe: ${sesja.ctNowe}</span>
    </div>
    <article class="karta">
      <div class="naglowek-karty muted">#${k.nr} · ${esc(k.rozdzial)} ${nowa ? '<span class="znaczek">NOWE</span>' : ''}
        ${faza === 'nauka' ? '<span class="kolor-info pogrubione">Pierwsza ekspozycja</span>' : ''}</div>
      <h1 class="temat">${esc(k.temat)}</h1>
      ${skr.length ? `<div class="skroty-karty">${skr.map((s) => `<a class="znaczek" href="#/skroty/${encodeURIComponent(s)}">${esc(s)} = ${esc(SKROTY[s].ang)}</a>`).join('')}</div>` : ''}
      ${srodek}
    </article>
    <p><a class="muted" href="#/koniec">Przerwij sesję</a></p>`;
}

function ocen(ocena) {
  const k = biezacaKarta();
  if (!k) return;
  const p = { ...(k.p || {}) };
  const nowy = nastepnyStan(k.p ? { ease: p.ease, interval: p.interval, repetitions: p.repetitions } : STAN_POCZATKOWY, ocena);
  const mn = document.getElementById('mnemonik')?.value.trim();
  const dzis = dataISO();
  stan.postep[k.id] = { ...p, ...nowy, due: dodajDni(dzis, nowy.interval), last: new Date().toISOString(), mnemonik: mn || p.mnemonik || '' };
  if (!stan.dni.includes(dzis)) stan.dni.push(dzis);
  zapisz();
  if (jestNowe(k)) sesja.ctNowe++; else sesja.ctPow++;
  sesja.idx++;
  sesja.faza = null;
  if (sesja.idx >= sesja.ids.length) location.hash = '#/koniec'; else render();
}

function widokKoniec() {
  ustawTytul('Koniec sesji');
  const s = sesja || { ctPow: 0, ctNowe: 0 };
  sesja = null;
  return `
    <section class="karta wysrodkowana">
      <h1>Sesja zakończona</h1>
      <p>Powtórzone: <strong>${s.ctPow}</strong> · Nowe: <strong>${s.ctNowe}</strong></p>
      <div class="rzad srodek"><a class="btn btn-primary" href="#/">Dashboard</a><a class="btn btn-ghost" href="#/sesja">Kolejna sesja</a></div>
    </section>`;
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
        <h2 class="kolor-accent">Jak działa metoda</h2>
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
        <h2 class="kolor-warn">System kształtów cyfr</h2>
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
      <h2 class="kolor-danger">Reset</h2>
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
  zapisz();
  return n;
}

// ─────────────────────────────────────────── routing i zdarzenia

function render(komunikat) {
  const [, trasa = '', arg] = location.hash.split('/');
  const widoki = { '': widokDashboard, sesja: widokSesja, karta: widokKarta, koniec: widokKoniec, dodaj: widokDodaj, metoda: widokMetoda, skroty: arg ? () => widokSkrot(decodeURIComponent(arg)) : widokSkroty, dane: widokDane };
  const html = (widoki[trasa] || widokDashboard)(komunikat);
  if (html) $app.innerHTML = html;
  const aktywna = trasa === 'karta' || trasa === 'koniec' ? 'sesja' : trasa;
  document.querySelectorAll('nav a').forEach((a) => a.toggleAttribute('aria-current', a.dataset.trasa === aktywna));
  $app.querySelector('[autofocus]')?.focus();
}
const komunikat = (typ, tekst) => `<div class="alert alert-${typ}">${esc(tekst)}</div>`;

$app.addEventListener('click', (e) => {
  const b = e.target.closest('[data-akcja]');
  if (!b) return;
  const a = b.dataset.akcja;
  if (a === 'szybka') { const n = +b.dataset.n; zacznijSesje('', n, n); }
  else if (a === 'test') { sesja.faza = 'test'; render(); }
  else if (a === 'odslon') { sesja.faza = 'reveal'; render(); }
  else if (a === 'ocena') ocen(+b.dataset.ocena);
  else if (a === 'iskra') { const el = document.getElementById('iskra'); el.textContent = iskra(biezacaKarta()); el.hidden = false; b.textContent = '🎲 Losuj jeszcze raz'; }
  else if (a === 'eksport') {
    const url = URL.createObjectURL(new Blob([JSON.stringify(stan, null, 2)], { type: 'application/json' }));
    Object.assign(document.createElement('a'), { href: url, download: `zderzeniownik_kopia_${dataISO()}.json` }).click();
    URL.revokeObjectURL(url);
  } else if (a === 'reset' && confirm('Na pewno usunąć cały postęp, zderzenia i własne pojęcia z tej przeglądarki? Tego nie da się cofnąć.')) {
    stan = { postep: {}, wlasne: [], dni: [] };
    zapisz();
    render(komunikat('ok', 'Postęp usunięty.'));
  }
});

$app.addEventListener('submit', (e) => {
  e.preventDefault();
  const f = Object.fromEntries(new FormData(e.target).entries());
  if (e.target.id === 'form-sesja') zacznijSesje(f.rozdzial, +f.limit || 0, +f.nowe || 0);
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
  if (e.target.id !== 'plik-importu' || !e.target.files[0]) return;
  try {
    const n = importuj(JSON.parse(await e.target.files[0].text()));
    render(komunikat('ok', `Zaimportowano postęp ${n} pojęć.`));
  } catch (err) {
    render(komunikat('danger', `Nie udało się zaimportować: ${err.message}`));
  }
});

document.addEventListener('keydown', (e) => {
  if (!sesja || !location.hash.startsWith('#/karta') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (['TEXTAREA', 'INPUT', 'SELECT'].includes(e.target.tagName)) return;
  if (e.key === ' ' || e.key === 'Enter') {
    // na przycisku spacja/Enter i tak wywoła jego kliknięcie — nie dubluj akcji
    if (['BUTTON', 'A'].includes(e.target.tagName)) return;
    if (sesja.faza === 'nauka' || sesja.faza === 'test') { e.preventDefault(); sesja.faza = sesja.faza === 'nauka' ? 'test' : 'reveal'; render(); }
  } else if (sesja.faza === 'reveal' && ['1', '2', '3', '4'].includes(e.key)) {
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
