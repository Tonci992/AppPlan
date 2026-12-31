#!/usr/bin/env bash
# Uključuje slanje ponuda e-mailom kroz Gmail. Pokreće se u Google Cloud Shellu, može se ponoviti bez štete.
# Nova lozinka ili druga adresa: bash postavi.sh nova-lozinka
set -euo pipefail
P=app-plan-3573d; cd "$(dirname "$0")"
kraj(){ echo; echo "STALO: $1"; exit 1; }
gcloud config set project "$P" --quiet >/dev/null 2>&1 || kraj "Nemaš pristup projektu $P. Prijavi se računom kojim otvaraš Firebase."
gcloud services enable cloudbilling.googleapis.com --quiet || kraj "Ne mogu uključiti usluge na projektu. Provjeri da si prijavljen kao vlasnik projekta."
[ "$(gcloud billing projects describe "$P" --format='value(billingEnabled)' 2>/dev/null)" = "True" ] || kraj "Projekt još nije na plaćenom planu (Blaze)."
echo "1/4 Uključujem potrebne usluge…"
gcloud services enable cloudfunctions.googleapis.com run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com --quiet
L=$(gcloud firestore databases describe --database='(default)' --format='value(locationId)')
case "$L" in eur3) R=europe-west1;; nam5|nam7) R=us-central1;; *) R=$L;; esac
echo "module.exports='$R';" > functions/regija.js
(cd functions && npm install --no-audit --no-fund --silent)
echo "2/4 Gmail…"
if [ "${1:-}" != "nova-lozinka" ] && gcloud secrets versions access latest --secret=HRAST_GMAIL >/dev/null 2>&1; then echo "    već postoji"; else
  read -rp "    Upiši Gmail adresu s koje idu ponude i stisni Enter: " U; U=$(printf %s "$U" | tr -d '[:space:]')
  case "$U" in ?*@?*.?*) ;; *) kraj "To nije e-mail adresa. Pokreni istu naredbu još jednom.";; esac
  read -rsp "    Zalijepi lozinku za aplikacije (16 slova) i stisni Enter. Neće se vidjeti na ekranu: " K; echo
  K=$(printf %s "$K" | tr -d '[:space:]'); [ "${#K}" = 16 ] || kraj "Lozinka za aplikacije ima 16 slova. Obična lozinka za Gmail ovdje ne radi. Pokreni istu naredbu još jednom."
  S=$(cd functions && HRAST_U="$U" HRAST_K="$K" node -e 'require("nodemailer").createTransport({host:"smtp.gmail.com",port:465,secure:true,auth:{user:process.env.HRAST_U,pass:process.env.HRAST_K},connectionTimeout:20000}).verify().then(()=>console.log("ok"),e=>console.log(e.code||"greska"))' || true)
  case "$S" in ok) ;; EAUTH) kraj "Gmail ne prihvaća adresu ili lozinku. Provjeri adresu, napravi novu lozinku za aplikacije i pokreni istu naredbu još jednom.";; *) echo "    Odavde ne mogu provjeriti lozinku ($S), provjerit će se pri prvom slanju.";; esac
  gcloud secrets describe HRAST_GMAIL >/dev/null 2>&1 || gcloud secrets create HRAST_GMAIL --replication-policy=automatic --quiet
  HRAST_U="$U" HRAST_K="$K" node -e 'process.stdout.write(JSON.stringify({u:process.env.HRAST_U,p:process.env.HRAST_K}))' | gcloud secrets versions add HRAST_GMAIL --data-file=- --quiet; unset K
fi
echo "3/4 Postavljam na Firebase, traje nekoliko minuta…"
F=firebase; command -v firebase >/dev/null 2>&1 || F="npx --yes firebase-tools"
D(){ $F deploy --only functions:posta --project "$P" --non-interactive --force; }
D || { echo "Prvo postavljanje zna zapeti dok se dozvole ne upišu. Čekam 2 minute i pokušavam ponovno…"; sleep 120; D; } || kraj "Postavljanje nije uspjelo. Pošalji Claudeu zadnjih 20 redaka."
echo "4/4 Uključujem gumb u aplikaciji…"
curl -sf -X PATCH "https://firestore.googleapis.com/v1/projects/$P/databases/(default)/documents/postavke/posta" -H "Authorization: Bearer $(gcloud auth print-access-token)" -H 'Content-Type: application/json' -d "{\"fields\":{\"regija\":{\"stringValue\":\"$R\"}}}" >/dev/null || kraj "Postavka nije upisana u bazu. Pokreni istu naredbu još jednom."
echo; echo "GOTOVO. Slanje ponuda je uključeno. Zatvori aplikaciju i otvori je ponovno."
