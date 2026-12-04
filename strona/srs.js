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
