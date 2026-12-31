# AI u web verziji (čitanje slika uz pomoć Claudea)
- `ai.js`: ide na web, učitava se odmah nakon `fb.bundle.js`. Proširuje samo `claude.use('sample')`. Dok u bazi nema `postavke/ai {regija}`, vraća null i aplikacija radi kao dosad.
- `functions/`: Cloud Function `citajSliku` (codebase `ai`, odvojeno od obavijesti). Prima samo prijavljene s dokumentom `korisnici/{uid}`. Najviše 100 slika dnevno za sve i 40 po osobi. Brojač i potrošeni tokeni su u `aistanje/{dan}`; pravila tu zbirku ne daju aplikaciji, novo pravilo ne treba.
- `postavi.sh`: pokreće ga Tonči u Cloud Shellu kad je Blaze uključen. Traži ključ, provjeri ga, spremi u Secret Manager (HRAST_CLAUDE), postavi funkciju i upiše `postavke/ai`. Novi ključ: `postavi.sh novi-kljuc`. Isključivanje: obrisati `postavke/ai`.
- Greške (`e.code`): session_expired, not_granted, image_rejected, rate_limited, limit_dana, nema_kredita, kljuc, veza, greska.
- Provjereno 30.12.2026. na v722 u probnoj bazi s lažnim odgovorom Claudea. Nije provjereno: pravi Claude, pravi rukopis, postavi.sh na pravom projektu.
