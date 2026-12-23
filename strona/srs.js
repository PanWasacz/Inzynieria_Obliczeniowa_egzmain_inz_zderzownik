// Algorytm SM-2 — wierna kopia app/srs.py (oceny 1-4 jak w Anki).
export const OCENA_NA_JAKOSC = { 1: 0, 2: 3, 3: 4, 4: 5 };
export const STAN_POCZATKOWY = { ease: 2.5, interval: 0, repetitions: 0 };

export function nastepnyStan({ ease, interval, repetitions }, ocena) {
  const q = OCENA_NA_JAKOSC[ocena];
  if (q === undefined) throw new Error(`zła ocena: ${ocena}`);
  if (q < 3) {
    repetitions = 0;
    interval = 1;
  } else {
    if (repetitions === 0) interval = 1;
    else if (repetitions === 1) interval = 6;
    // Math.round ≠ round() Pythona dla .5, ale ease ma 3 miejsca po przecinku, więc remis prawie nie występuje
    else interval = Math.max(1, Math.round(interval * ease));
    repetitions += 1;
  }
  ease = Math.max(1.3, ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));
  return { ease: Math.round(ease * 1000) / 1000, interval, repetitions };
}

// Daty jako 'RRRR-MM-DD' w czasie lokalnym (toISOString dałoby UTC i zły dzień po północy).
export function dataISO(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function dodajDni(iso, n) {
  const [r, m, d] = iso.split('-').map(Number);
  return dataISO(new Date(r, m - 1, d + n));
}

// Passa: kolejne dni z powtórkami, licząc od dziś (albo od wczoraj, jeśli dziś jeszcze nic).
export function passa(dni, dzis = dataISO()) {
  const zbior = new Set(dni);
  let kursor = zbior.has(dzis) ? dzis : dodajDni(dzis, -1);
  let n = 0;
  while (zbior.has(kursor)) { n++; kursor = dodajDni(kursor, -1); }
  return n;
}

// ── kolejka „jedno pojęcie naraz”: w trakcie nauki karty wracają po kilku innych, a między dniami rządzi SM-2
export const PO_NAUCE = 3; // nowe pojęcie po przeczytaniu wraca jako test po tylu kartach
export const OPANOWANE_OD = 21; // dni interwału, jak w app/storage.py
export const UMIEM = 5; // przycisk „Już to umiem”: od razu opanowane, sprawdzenie dopiero po OPANOWANE_OD dniach

// p = zapisany postęp pojęcia (albo null). Zwraca nowy stan i `powrot` = po ilu kartach pokazać je znowu (null = już nie dziś).
export function wynikOceny(p, ocena, dzis) {
  if (ocena === UMIEM) {
    const { ease, interval, repetitions } = p || STAN_POCZATKOWY;
    const dni = Math.max(OPANOWANE_OD, interval);
    return { ease, interval: dni, repetitions: Math.max(2, repetitions), due: dodajDni(dzis, dni), powrot: null };
  }
  const pierwszyRaz = !p?.due;
  const powrot = { 1: 3, 2: 6, 3: pierwszyRaz ? 12 : null }[ocena] ?? null;
  // powtórka przed terminem to tylko ćwiczenie: nie wydłuża interwału, ale zapomnienie go zeruje
  if (!pierwszyRaz && p.due > dzis) {
    const { ease, interval, repetitions, due } = p;
    return ocena === 1
      ? { ease, interval: 1, repetitions: 0, due: dodajDni(dzis, 1), powrot }
      : { ease, interval, repetitions, due, powrot };
  }
  const nowy = nastepnyStan(p || STAN_POCZATKOWY, ocena);
  return { ...nowy, due: dodajDni(dzis, nowy.interval), powrot };
}

// Kolejność: karty, których pora wrócić → zaległe → losowe nowe → powroty przed czasem, gdy nic innego nie zostało.
export function nastepnaKarta(karty, powroty, licznik, dzis, losuj = Math.random) {
  const poId = new Map(karty.map((k) => [k.id, k]));
  const kolejka = powroty.filter((x) => poId.has(x.id)).sort((a, b) => a.po - b.po);
  if (kolejka[0]?.po <= licznik) return poId.get(kolejka[0].id);
  const czeka = new Set(kolejka.map((x) => x.id));
  const wolne = karty.filter((k) => !czeka.has(k.id));
  const zalegle = wolne.filter((k) => k.p?.due && k.p.due <= dzis).sort((a, b) => a.p.due.localeCompare(b.p.due));
  if (zalegle.length) return zalegle[0];
  const nowe = wolne.filter((k) => !k.p?.due);
  if (nowe.length) return nowe[Math.floor(losuj() * nowe.length)];
  return kolejka.length ? poId.get(kolejka[0].id) : null;
}
