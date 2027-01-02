# APP PLAN – Proizvodnja (Klesarija Hrast)

Aplikacija za praćenje proizvodnje. Radi u pregledniku i može se dodati na početni zaslon mobitela.

Adresa: https://tonci992.github.io/AppPlan/
Zadnja verzija: v814

## Datoteke

| Datoteka | Što je |
|---|---|
| `index.html` | Cijela aplikacija |
| `config.js` | Postavke Firebase projekta (nije tajna, ali bez lozinki) |
| `fb.bundle.js` | Firebase biblioteka (baza i prijava) |
| `firestore.rules` | Pravila baze: tko smije čitati i pisati. Kopiraju se u Firebase konzolu. |
| `manifest.webmanifest`, `sw.js`, `icon-*.png` | Da se aplikacija može instalirati na mobitel |

## Važno

- U repozitorij **ne idu** podaci kupaca, lozinke ni PIN-ovi. Podaci su u Firebase bazi.
- Prijava: ime + osobni PIN. PIN-ove postavlja administrator (Tonči) u *Ostalo › Uređaji i PIN-ovi*.
- Svaka nova verzija: promijeni se `index.html`, a mobiteli dobiju novu verziju kod sljedećeg otvaranja.
<!-- 1797624576 -->
<!-- 1797912623 -->
<!-- 1798402050 -->
<!-- 1798568685 -->
