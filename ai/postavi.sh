#!/usr/bin/env bash
# Uključuje čitanje slika i poruka te traženje firme po imenu (Claude) u web verziji. Pokreće se u Google Cloud Shellu, može se ponoviti bez štete.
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
echo "2/4 Ključ za Claude…"
if [ "${1:-}" != "novi-kljuc" ] && gcloud secrets versions access latest --secret=HRAST_CLAUDE >/dev/null 2>&1; then echo "    već postoji"; else
  read -rsp "    Zalijepi ključ (počinje sa sk-ant-) i stisni Enter. Neće se vidjeti na ekranu: " K; echo
  K=$(printf %s "$K" | tr -d '[:space:]'); case "$K" in sk-ant-*) ;; *) kraj "To nije ključ. Pokreni istu naredbu još jednom.";; esac
  S=$(cd functions && HRAST_K="$K" node -e 'const A=require("@anthropic-ai/sdk");new A({apiKey:process.env.HRAST_K}).models.retrieve("claude-opus-5-6").then(()=>console.log("ok"),e=>console.log(e.status||"nema veze"))' || true)
  [ "$S" = ok ] || kraj "Claude ne prihvaća taj ključ (odgovor $S). Napravi novi i pokreni istu naredbu još jednom."
  gcloud secrets describe HRAST_CLAUDE >/dev/null 2>&1 || gcloud secrets create HRAST_CLAUDE --replication-policy=automatic --quiet
  printf %s "$K" | gcloud secrets versions add HRAST_CLAUDE --data-file=- --quiet; unset K
fi
echo "3/4 Postavljam na Firebase, traje nekoliko minuta…"
F=firebase; command -v firebase >/dev/null 2>&1 || F="npx --yes firebase-tools"
D(){ $F deploy --only functions:ai --project "$P" --non-interactive --force; }
D || { echo "Prvo postavljanje zna zapeti dok se dozvole ne upišu. Čekam 2 minute i pokušavam ponovno…"; sleep 120; D; } || kraj "Postavljanje nije uspjelo. Pošalji Claudeu zadnjih 20 redaka."
echo "4/4 Uključujem Claude u aplikaciji…"
curl -sf -X PATCH "https://firestore.googleapis.com/v1/projects/$P/databases/(default)/documents/postavke/ai" -H "Authorization: Bearer $(gcloud auth print-access-token)" -H 'Content-Type: application/json' -d "{\"fields\":{\"regija\":{\"stringValue\":\"$R\"},\"v\":{\"integerValue\":\"2\"},\"firma\":{\"booleanValue\":true}}}" >/dev/null || kraj "Postavka nije upisana u bazu. Pokreni istu naredbu još jednom."
echo; echo "GOTOVO. Zatvori aplikaciju i otvori je ponovno, pa probaj Slikaj u Nestingu i Popuni iz upita u projektu."
