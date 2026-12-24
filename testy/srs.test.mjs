// Uruchom: node testy/srs.test.mjs — porównuje JS z app/srs.py na tych samych sekwencjach ocen.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import katex from '../strona/katex/katex.min.js';
import { nastepnyStan, STAN_POCZATKOWY, dodajDni, passa, UMIEM, wynikOceny, nastepnaKarta } from '../strona/srs.js';

const sekwencje = [[3, 3, 3, 3, 3], [4, 4, 4, 4], [1, 3, 2, 4, 3, 1, 3], [2, 2, 2, 2, 2, 2], [3, 1, 1, 1, 4]];
const py = JSON.parse(execFileSync('python', ['-c', `
import json, sys
sys.path.insert(0, '.')
from app.srs import StanSRS, nastepny_stan
out = []
for seq in ${JSON.stringify(sekwencje)}:
    s = StanSRS(2.5, 0, 0); kroki = []
    for o in seq:
        s = nastepny_stan(s, o); kroki.append([s.ease, s.interval, s.repetitions])
    out.append(kroki)
print(json.dumps(out))`], { encoding: 'utf-8' }));

sekwencje.forEach((seq, i) => {
  let s = { ...STAN_POCZATKOWY };
  seq.forEach((o, j) => {
    s = nastepnyStan(s, o);
    assert.deepEqual([s.ease, s.interval, s.repetitions], py[i][j], `sekwencja ${seq}, krok ${j}`);
  });
});

assert.equal(dodajDni('2026-12-31', 1), '2027-01-01');
assert.equal(dodajDni('2026-03-01', -1), '2026-02-28');
assert.equal(passa(['2026-12-04', '2026-12-03', '2026-12-01'], '2026-12-04'), 2);
assert.equal(passa(['2026-12-03', '2026-12-02'], '2026-12-04'), 2); // dziś jeszcze nic — liczymy od wczoraj
assert.equal(passa([], '2026-12-04'), 0);

// wynikOceny: pierwszy raz, ćwiczenie przed terminem, prawdziwa powtórka
const D = '2026-12-04';
const p1 = wynikOceny(null, 3, D);
assert.deepEqual(p1, { ease: 2.5, interval: 1, repetitions: 1, due: '2026-12-05', powrot: 12 });
assert.deepEqual(wynikOceny(p1, 4, D), { ...p1, powrot: null }); // ćwiczenie nie wydłuża interwału
assert.deepEqual(wynikOceny({ ...p1, interval: 40, repetitions: 5, due: '2027-01-01' }, 1, D), { ease: 2.5, interval: 1, repetitions: 0, due: '2026-12-05', powrot: 3 });
assert.equal(wynikOceny(p1, 3, '2026-12-05').interval, 6);
assert.equal(wynikOceny({ ...STAN_POCZATKOWY, due: null, mnemonik: 'x' }, 3, D).powrot, 12); // samo zderzenie ≠ nauczone

// „Już to umiem”: od razu opanowane, nigdy nie skraca dłuższego interwału, potem działa zwykły SM-2
const um = wynikOceny(null, UMIEM, D);
assert.deepEqual(um, { ease: 2.5, interval: 21, repetitions: 2, due: '2026-12-25', powrot: null });
assert.equal(wynikOceny({ ...um, interval: 40 }, UMIEM, D).interval, 40);
assert.equal(wynikOceny(um, 3, '2026-12-25').interval, 53);

// bank: każda karta ma komplet pól, a para rozdział|temat (klucz postępu) się nie powtarza
const bank = JSON.parse(readFileSync('data/koncepty.json', 'utf-8'));
for (const k of bank) for (const p of ['rozdzial', 'temat', 'fakt', 'teoria', 'przyklad']) assert.ok(k[p]?.trim(), `${k.temat}: brak pola ${p}`);
// wzory w przykładach: $ w parach i poprawny LaTeX
for (const k of bank) {
  for (const linia of k.przyklad.split('\n')) {
    const czesci = linia.split('$');
    assert.ok(czesci.length % 2, `${k.temat}: niesparowany $`);
    czesci.forEach((c, i) => { if (i % 2) katex.renderToString(c, { throwOnError: true, strict: 'error' }); });
  }
}
assert.equal(new Set(bank.map((k) => `${k.rozdzial}|${k.temat}`)).size, bank.length);

// nastepnaKarta: pora wrócić → zaległe → nowe → powrót przed czasem → koniec
const zal = { id: 'z', p: { due: '2026-12-01' } }, nowa = { id: 'n', p: null }, jutro = { id: 'j', p: { due: '2026-12-05' } };
const wybor = (karty, powroty, licznik) => nastepnaKarta(karty, powroty, licznik, D, () => 0)?.id;
assert.equal(wybor([zal, nowa, jutro], [{ id: 'j', po: 5 }], 5), 'j');
assert.equal(wybor([zal, nowa, jutro], [{ id: 'j', po: 5 }], 4), 'z');
assert.equal(wybor([nowa, jutro], [{ id: 'j', po: 5 }], 4), 'n');
assert.equal(wybor([jutro], [{ id: 'j', po: 5 }], 4), 'j');
assert.equal(wybor([jutro], [{ id: 'usunięte', po: 0 }], 4), undefined);
console.log('OK: SM-2 w JS zgodny z app/srs.py, kolejka kart działa, bank kompletny');
