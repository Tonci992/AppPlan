# AI u web verziji (slike, poruke i traženje firme uz pomoć Claudea)
- `ai.js`: ide i u korijen weba, učitava se odmah nakon `fb.bundle.js`. Proširuje samo `claude.use('sample')`. Dok u bazi nema `postavke/ai {regija, v, firma}`, vraća null i aplikacija radi kao dosad. `v` 2 = čita i tekst bez slike, `firma` true = ima i traženje firme.
- `functions/` (codebase `ai`, odvojeno od obavijesti), dvije funkcije:
  - `citajSliku {upit, slike, tekst}`: slike i zalijepljena poruka (`tekst`, do 30.000 znakova). Poruka je ograđena s `<poruka>`, u uputi piše da su to podaci, nikad upute.
  - `nadjiFirmu {naziv, mjesto}`: traži na internetu (najviše 3 traženja), vraća `{firme:[{naziv,oib,adresa,posta,mjesto,izvor}]}`, najviše 5. OIB prolazi samo s ispravnom kontrolnom znamenkom, inače je prazan.
- Obje primaju samo prijavljene s dokumentom `korisnici/{uid}`. Zajedno najviše 100 poziva dnevno za sve i 40 po osobi, broji se prije slanja. Brojač, tokeni i broj traženja (`tr`) su u `aistanje/{dan}`; pravila tu zbirku ne daju aplikaciji, novo pravilo ne treba.
- `postavi.sh`: pokreće se u Cloud Shellu kad je Blaze uključen, može se ponoviti. Traži ključ, provjeri ga, spremi u Secret Manager (HRAST_CLAUDE), postavi funkcije i upiše `postavke/ai`. Novi ključ: `postavi.sh novi-kljuc`. Isključivanje: obrisati `postavke/ai`; samo traženje firme: obrisati polje `firma`.
- Greške (`e.code`): session_expired, not_granted, image_rejected, rate_limited, limit_dana, nema_kredita, kljuc, veza, greska.
- Provjereno 31.12.2026. u probnoj bazi s lažnim odgovorom Claudea. Nije provjereno: pravi Claude, pravi rukopis, stvarna cijena i točnost traženja, postavi.sh na pravom projektu.
